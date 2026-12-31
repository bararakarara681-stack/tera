-- Symulacja nigdy nie potwierdza wysłania oferty.
CREATE TABLE task_dry_runs (
 task_id uuid PRIMARY KEY REFERENCES tasks ON DELETE CASCADE,
 status text NOT NULL CHECK(status IN ('STARTED','DONE','NEEDS_HUMAN')),
 started_at timestamptz NOT NULL DEFAULT now(),
 finished_at timestamptz,
 verification_json jsonb NOT NULL DEFAULT '{}'
);
CREATE INDEX tasks_due ON tasks(created_at,id) WHERE status='QUEUED';
