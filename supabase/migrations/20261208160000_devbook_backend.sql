create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text,
  avatar_url text,
  created_at timestamptz not null default now()
);

create table public.notebooks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 80),
  description text not null default '' check (char_length(description) <= 280),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.pages (
  id uuid primary key default gen_random_uuid(),
  notebook_id uuid not null references public.notebooks (id) on delete cascade,
  page_number integer not null check (page_number >= 1),
  created_at timestamptz not null default now(),
  constraint pages_notebook_page_number_key unique (notebook_id, page_number)
);

create table public.resources (
  id uuid primary key default gen_random_uuid(),
  page_id uuid not null references public.pages (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  url text not null check (
    char_length(url) <= 2048 and url ~* '^https?://[^[:space:]]+$'
  ),
  description text not null default '' check (char_length(description) <= 320),
  image_url text check (
    image_url is null or (
      char_length(image_url) <= 2048
      and image_url ~* '^https?://[^[:space:]]+$'
    )
  ),
  favicon_url text check (
    favicon_url is null or (
      char_length(favicon_url) <= 2048
      and favicon_url ~* '^https?://[^[:space:]]+$'
    )
  ),
  category text not null check (
    category in ('Projet', 'Site web', 'Application', 'Outil dev', 'Documentation', 'Autre')
  ),
  position integer not null check (position between 1 and 6),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint resources_page_position_key unique (page_id, position)
);

create table public.favorites (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  resource_id uuid not null references public.resources (id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint favorites_user_resource_key unique (user_id, resource_id)
);

create index notebooks_user_updated_idx on public.notebooks (user_id, updated_at desc);
create index favorites_user_created_idx on public.favorites (user_id, created_at desc);
create index favorites_resource_idx on public.favorites (resource_id);

create function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name, avatar_url)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name'),
    new.raw_user_meta_data ->> 'avatar_url'
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_auth_user();

insert into public.profiles (id, display_name, avatar_url)
select
  u.id,
  coalesce(u.raw_user_meta_data ->> 'full_name', u.raw_user_meta_data ->> 'name'),
  u.raw_user_meta_data ->> 'avatar_url'
from auth.users u
on conflict (id) do nothing;

create function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger notebooks_set_updated_at
  before update on public.notebooks
  for each row execute function public.set_updated_at();

create trigger resources_set_updated_at
  before update on public.resources
  for each row execute function public.set_updated_at();

create function public.touch_notebook_updated_at()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  affected_page_id uuid;
  affected_notebook_id uuid;
begin
  if tg_table_name = 'pages' then
    affected_notebook_id := coalesce(new.notebook_id, old.notebook_id);
  else
    affected_page_id := coalesce(new.page_id, old.page_id);
    select p.notebook_id into affected_notebook_id
    from public.pages p
    where p.id = affected_page_id;
  end if;

  if affected_notebook_id is not null then
    update public.notebooks
    set updated_at = now()
    where id = affected_notebook_id;
  end if;
  return coalesce(new, old);
end;
$$;

create trigger pages_touch_notebook
  after insert or delete on public.pages
  for each row execute function public.touch_notebook_updated_at();

create trigger resources_touch_notebook
  after insert or update or delete on public.resources
  for each row execute function public.touch_notebook_updated_at();

create function public.create_notebook(p_title text, p_description text default '')
returns setof public.notebooks
language plpgsql
security definer
set search_path = ''
as $$
declare
  created_notebook public.notebooks;
begin
  if auth.uid() is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  insert into public.notebooks (user_id, title, description)
  values (auth.uid(), btrim(p_title), coalesce(p_description, ''))
  returning * into created_notebook;

  insert into public.pages (notebook_id, page_number)
  values (created_notebook.id, 1);

  return next created_notebook;
end;
$$;

create function public.create_page(p_notebook_id uuid)
returns setof public.pages
language plpgsql
security definer
set search_path = ''
as $$
declare
  created_page public.pages;
  next_page_number integer;
begin
  perform 1
  from public.notebooks n
  where n.id = p_notebook_id and n.user_id = auth.uid()
  for update;
  if not found then
    return;
  end if;

  select coalesce(max(p.page_number), 0) + 1
  into next_page_number
  from public.pages p
  where p.notebook_id = p_notebook_id;

  insert into public.pages (notebook_id, page_number)
  values (p_notebook_id, next_page_number)
  returning * into created_page;

  return next created_page;
end;
$$;

create function public.delete_page(p_page_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  owned_notebook_id uuid;
  page_count integer;
  remaining_page record;
  next_page_number integer := 0;
begin
  select p.notebook_id
  into owned_notebook_id
  from public.pages p
  join public.notebooks n on n.id = p.notebook_id
  where p.id = p_page_id and n.user_id = auth.uid()
  for update of n;
  if not found then
    return 'not_found';
  end if;

  select count(*) into page_count
  from public.pages p
  where p.notebook_id = owned_notebook_id;
  if page_count <= 1 then
    return 'last_page';
  end if;

  delete from public.pages where id = p_page_id;

  for remaining_page in
    select p.id
    from public.pages p
    where p.notebook_id = owned_notebook_id
    order by p.page_number
  loop
    next_page_number := next_page_number + 1;
    update public.pages
    set page_number = next_page_number
    where id = remaining_page.id and page_number <> next_page_number;
  end loop;

  return 'deleted';
end;
$$;

alter table public.profiles enable row level security;
alter table public.notebooks enable row level security;
alter table public.pages enable row level security;
alter table public.resources enable row level security;
alter table public.favorites enable row level security;

create policy profiles_select_own on public.profiles
  for select to authenticated using (id = (select auth.uid()));
create policy profiles_update_own on public.profiles
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

create policy notebooks_select_own on public.notebooks
  for select to authenticated using (user_id = (select auth.uid()));
create policy notebooks_update_own on public.notebooks
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
create policy notebooks_delete_own on public.notebooks
  for delete to authenticated using (user_id = (select auth.uid()));

create policy pages_select_own on public.pages
  for select to authenticated
  using (
    exists (
      select 1 from public.notebooks n
      where n.id = pages.notebook_id and n.user_id = (select auth.uid())
    )
  );

create policy resources_select_own on public.resources
  for select to authenticated
  using (
    exists (
      select 1
      from public.pages p
      join public.notebooks n on n.id = p.notebook_id
      where p.id = resources.page_id and n.user_id = (select auth.uid())
    )
  );
create policy resources_insert_own on public.resources
  for insert to authenticated
  with check (
    exists (
      select 1
      from public.pages p
      join public.notebooks n on n.id = p.notebook_id
      where p.id = resources.page_id and n.user_id = (select auth.uid())
    )
  );
create policy resources_update_own on public.resources
  for update to authenticated
  using (
    exists (
      select 1
      from public.pages p
      join public.notebooks n on n.id = p.notebook_id
      where p.id = resources.page_id and n.user_id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1
      from public.pages p
      join public.notebooks n on n.id = p.notebook_id
      where p.id = resources.page_id and n.user_id = (select auth.uid())
    )
  );
create policy resources_delete_own on public.resources
  for delete to authenticated
  using (
    exists (
      select 1
      from public.pages p
      join public.notebooks n on n.id = p.notebook_id
      where p.id = resources.page_id and n.user_id = (select auth.uid())
    )
  );

create policy favorites_select_own on public.favorites
  for select to authenticated
  using (
    user_id = (select auth.uid())
    and exists (
      select 1
      from public.resources r
      join public.pages p on p.id = r.page_id
      join public.notebooks n on n.id = p.notebook_id
      where r.id = favorites.resource_id and n.user_id = (select auth.uid())
    )
  );
create policy favorites_insert_own on public.favorites
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1
      from public.resources r
      join public.pages p on p.id = r.page_id
      join public.notebooks n on n.id = p.notebook_id
      where r.id = favorites.resource_id and n.user_id = (select auth.uid())
    )
  );
create policy favorites_delete_own on public.favorites
  for delete to authenticated
  using (
    user_id = (select auth.uid())
    and exists (
      select 1
      from public.resources r
      join public.pages p on p.id = r.page_id
      join public.notebooks n on n.id = p.notebook_id
      where r.id = favorites.resource_id and n.user_id = (select auth.uid())
    )
  );

revoke all on public.profiles, public.notebooks, public.pages, public.resources, public.favorites
  from anon, authenticated;
grant select on public.profiles, public.notebooks, public.pages, public.resources, public.favorites
  to authenticated;
grant update (display_name, avatar_url) on public.profiles to authenticated;
grant update (title, description) on public.notebooks to authenticated;
grant delete on public.notebooks to authenticated;
grant insert (page_id, title, url, description, image_url, favicon_url, category, position)
  on public.resources to authenticated;
grant delete on public.resources to authenticated;
grant update (title, url, description, image_url, favicon_url, category, position)
  on public.resources to authenticated;
grant insert (user_id, resource_id), delete on public.favorites to authenticated;

revoke all on function public.handle_new_auth_user() from public, anon, authenticated;
revoke all on function public.set_updated_at() from public, anon, authenticated;
revoke all on function public.touch_notebook_updated_at() from public, anon, authenticated;
revoke all on function public.create_notebook(text, text) from public, anon, authenticated;
revoke all on function public.create_page(uuid) from public, anon, authenticated;
revoke all on function public.delete_page(uuid) from public, anon, authenticated;
grant execute on function public.create_notebook(text, text) to authenticated;
grant execute on function public.create_page(uuid) to authenticated;
grant execute on function public.delete_page(uuid) to authenticated;
