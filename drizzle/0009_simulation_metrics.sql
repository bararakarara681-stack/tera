ALTER TABLE task_dry_runs ADD COLUMN lateness_ms bigint CHECK (lateness_ms >= 0);
CREATE INDEX dry_runs_finished ON task_dry_runs(finished_at) WHERE finished_at IS NOT NULL;
