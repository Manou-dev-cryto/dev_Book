type Table<Row, Insert, Update = Partial<Insert>> = {
  Row: Row;
  Insert: Insert;
  Update: Update;
  Relationships: [];
};

export type NotebookRow = {
  id: string;
  user_id: string;
  title: string;
  description: string;
  created_at: string;
  updated_at: string;
};

export type PageRow = {
  id: string;
  notebook_id: string;
  page_number: number;
  created_at: string;
};

export type ResourceRow = {
  id: string;
  page_id: string;
  title: string;
  url: string;
  description: string;
  image_url: string | null;
  favicon_url: string | null;
  category: string;
  position: number;
  created_at: string;
  updated_at: string;
};

export type FavoriteRow = {
  id: string;
  user_id: string;
  resource_id: string;
  created_at: string;
};

export interface Database {
  public: {
    Tables: {
      profiles: Table<
        {
          id: string;
          display_name: string | null;
          avatar_url: string | null;
          created_at: string;
        },
        {
          id: string;
          display_name?: string | null;
          avatar_url?: string | null;
          created_at?: string;
        }
      >;
      notebooks: Table<
        NotebookRow,
        {
          id?: string;
          user_id: string;
          title: string;
          description?: string;
          created_at?: string;
          updated_at?: string;
        }
      >;
      pages: Table<
        PageRow,
        {
          id?: string;
          notebook_id: string;
          page_number: number;
          created_at?: string;
        }
      >;
      resources: Table<
        ResourceRow,
        {
          id?: string;
          page_id: string;
          title: string;
          url: string;
          description?: string;
          image_url?: string | null;
          favicon_url?: string | null;
          category: string;
          position: number;
          created_at?: string;
          updated_at?: string;
        }
      >;
      favorites: Table<
        FavoriteRow,
        {
          id?: string;
          user_id: string;
          resource_id: string;
          created_at?: string;
        }
      >;
    };
    Views: Record<string, never>;
    Functions: {
      create_notebook: {
        Args: { p_title: string; p_description?: string };
        Returns: NotebookRow[];
      };
      create_page: {
        Args: { p_notebook_id: string };
        Returns: PageRow[];
      };
      delete_page: {
        Args: { p_page_id: string };
        Returns: string;
      };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
}
