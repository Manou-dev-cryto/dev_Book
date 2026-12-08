begin;

select plan(23);

insert into auth.users (
  id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at
) values
  (
    '11111111-1111-4111-8111-111111111111', 'authenticated', 'authenticated',
    'owner@example.test', '', now(), '{"provider":"email"}', '{}', now(), now()
  ),
  (
    '22222222-2222-4222-8222-222222222222', 'authenticated', 'authenticated',
    'other@example.test', '', now(), '{"provider":"email"}', '{}', now(), now()
  );

insert into public.notebooks (id, user_id, title)
values
  (
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    '11111111-1111-4111-8111-111111111111',
    'Owner notebook'
  ),
  (
    'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
    '22222222-2222-4222-8222-222222222222',
    'Other notebook'
  );

insert into public.pages (id, notebook_id, page_number)
values
  (
    'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
    'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    1
  ),
  (
    'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
    'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
    1
  );

insert into public.resources (
  id, page_id, title, url, category, position
)
select
  ('eeeeeeee-eeee-4eee-8eee-' || lpad(slot::text, 12, '0'))::uuid,
  'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
  'Resource ' || slot,
  'https://example.com/' || slot,
  'Documentation',
  slot
from generate_series(1, 6) as slot;

insert into public.resources (id, page_id, title, url, category, position)
values (
  'ffffffff-ffff-4fff-8fff-ffffffffffff',
  'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
  'Private resource',
  'https://example.org',
  'Documentation',
  1
);

set local role authenticated;
select set_config(
  'request.jwt.claim.sub',
  '11111111-1111-4111-8111-111111111111',
  true
);

select is((select count(*) from public.notebooks), 1::bigint, 'user sees only their notebook');
select is((select count(*) from public.pages), 1::bigint, 'user sees only their pages');
select is((select count(*) from public.resources), 6::bigint, 'user sees their six resources');
select is(
  (select count(*) from public.resources where id = 'ffffffff-ffff-4fff-8fff-ffffffffffff'),
  0::bigint,
  'user cannot read another account resource'
);
select throws_ok(
  $$insert into public.resources (page_id, title, url, category, position)
    values ('cccccccc-cccc-4ccc-8ccc-cccccccccccc', 'Duplicate', 'https://example.com/x', 'Documentation', 1)$$,
  '23505',
  null,
  'database rejects a duplicate slot'
);
select throws_ok(
  $$insert into public.resources (page_id, title, url, category, position)
    values ('cccccccc-cccc-4ccc-8ccc-cccccccccccc', 'Seventh', 'https://example.com/x', 'Documentation', 7)$$,
  '23514',
  null,
  'database rejects a seventh slot'
);
select throws_ok(
  $$insert into public.favorites (user_id, resource_id)
    values ('11111111-1111-4111-8111-111111111111', 'ffffffff-ffff-4fff-8fff-ffffffffffff')$$,
  '42501',
  null,
  'user cannot favorite another account resource'
);
select throws_ok(
  $$insert into public.resources (page_id, title, url, category, position)
    values ('dddddddd-dddd-4ddd-8ddd-dddddddddddd', 'Foreign page', 'https://example.net', 'Documentation', 2)$$,
  '42501',
  null,
  'user cannot create a resource on another account page'
);
select is(
  (select page_number from public.create_page('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa')),
  2,
  'create_page allocates the next sequential number'
);
select is(
  public.delete_page((
    select id from public.pages
    where notebook_id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa' and page_number = 2
  )),
  'deleted',
  'delete_page removes an owned page'
);
select is(
  public.delete_page('cccccccc-cccc-4ccc-8ccc-cccccccccccc'),
  'last_page',
  'delete_page preserves at least one page'
);
select is(
  (select count(*) from public.create_notebook('RPC notebook', 'created atomically')),
  1::bigint,
  'create_notebook creates a notebook'
);
select is(
  (
    select count(*)
    from public.pages p
    join public.notebooks n on n.id = p.notebook_id
    where n.title = 'RPC notebook'
  ),
  1::bigint,
  'create_notebook creates the first page atomically'
);
select lives_ok(
  $$update public.resources set title = 'Updated resource'
    where id = 'eeeeeeee-eeee-4eee-8eee-000000000001'$$,
  'user can update an owned resource'
);
select is(
  (select title from public.resources where id = 'eeeeeeee-eeee-4eee-8eee-000000000001'),
  'Updated resource',
  'resource update is persisted'
);
select lives_ok(
  $$insert into public.favorites (user_id, resource_id)
    values ('11111111-1111-4111-8111-111111111111', 'eeeeeeee-eeee-4eee-8eee-000000000001')$$,
  'user can favorite an owned resource'
);
select is(
  (select count(*) from public.favorites),
  1::bigint,
  'favorite is stored'
);
select lives_ok(
  $$delete from public.favorites
    where user_id = '11111111-1111-4111-8111-111111111111'
      and resource_id = 'eeeeeeee-eeee-4eee-8eee-000000000001'$$,
  'user can remove an owned favorite'
);
select is(
  (select count(*) from public.favorites),
  0::bigint,
  'favorite removal is persisted'
);
select lives_ok(
  $$delete from public.resources
    where id = 'eeeeeeee-eeee-4eee-8eee-000000000001'$$,
  'user can delete an owned resource'
);
select is(
  (select count(*) from public.resources),
  5::bigint,
  'resource deletion is persisted'
);

select set_config(
  'request.jwt.claim.sub',
  '22222222-2222-4222-8222-222222222222',
  true
);
select is((select count(*) from public.notebooks), 1::bigint, 'second user sees only their notebook');
select is(
  (select count(*) from public.resources where id = 'eeeeeeee-eeee-4eee-8eee-000000000002'),
  0::bigint,
  'second user cannot read the first account resource'
);
select * from finish();

rollback;
