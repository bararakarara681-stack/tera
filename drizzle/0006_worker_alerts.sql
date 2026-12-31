CREATE TABLE worker_alerts (
 code text PRIMARY KEY,
 opened_at timestamptz NOT NULL DEFAULT now()
);
