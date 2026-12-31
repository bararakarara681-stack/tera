CREATE TABLE offer_preparations (
  lead_id uuid NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
  finished_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  success boolean NOT NULL,
  duration_ms bigint NOT NULL CHECK (duration_ms >= 0),
  calls integer NOT NULL CHECK (calls >= 0),
  input_tokens bigint NOT NULL CHECK (input_tokens >= 0),
  output_tokens bigint NOT NULL CHECK (output_tokens >= 0),
  unpriced integer NOT NULL CHECK (unpriced BETWEEN 0 AND calls),
  micro_usd numeric NOT NULL CHECK (micro_usd >= 0)
);
CREATE INDEX preparations_finished ON offer_preparations(finished_at);
CREATE INDEX preparations_lead ON offer_preparations(lead_id);
