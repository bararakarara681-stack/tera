CREATE TABLE studio_projects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  category text NOT NULL,
  style text,
  materials_tags text[] NOT NULL DEFAULT '{}',
  features_tags text[] NOT NULL DEFAULT '{}',
  location_region text,
  short_summary text NOT NULL DEFAULT '',
  approved_for_sharing boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE project_photos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES studio_projects(id) ON DELETE CASCADE,
  file_path text NOT NULL,
  sha256 text UNIQUE NOT NULL,
  shot_type text NOT NULL DEFAULT 'HERO_WIDE' CHECK (shot_type in ('HERO_WIDE','DETAIL','LAYOUT','OPEN_STORAGE','BEFORE_AFTER')),
  vlm_description text,
  manual_features text[] DEFAULT NULL,
  detected_features text[] NOT NULL DEFAULT '{}',
  embedding vector(1536),
  quality_score int NOT NULL DEFAULT 3 CHECK (quality_score BETWEEN 1 AND 5),
  usage_count_30d int NOT NULL DEFAULT 0,
  last_used_at timestamptz,
  indexed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX project_photos_by_project ON project_photos(project_id);
CREATE INDEX project_photos_search ON project_photos USING hnsw (embedding vector_cosine_ops);
