ALTER TABLE offer_preparations
  ADD COLUMN embedding_reuses integer NOT NULL DEFAULT 0 CHECK (embedding_reuses >= 0);
