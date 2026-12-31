CREATE TABLE accounts (
 code text PRIMARY KEY,
 role text NOT NULL CHECK(role IN ('BIZ','CHILD')),
 status text NOT NULL DEFAULT 'DISABLED' CHECK(status IN ('ACTIVE','NEEDS_HUMAN','DISABLED')),
 participating boolean NOT NULL DEFAULT false,
 stage integer NOT NULL DEFAULT 0 CHECK(stage BETWEEN 0 AND 2),
 comment_limit integer NOT NULL DEFAULT 1,
 dm_limit integer NOT NULL DEFAULT 0,
 revision integer NOT NULL DEFAULT 0,
 CHECK (status <> 'ACTIVE' OR participating),
 CHECK (comment_limit BETWEEN 0 AND CASE WHEN role='BIZ' THEN CASE WHEN stage=2 THEN 12 ELSE 5 END ELSE CASE WHEN stage=2 THEN 4 ELSE 2 END END),
 CHECK (dm_limit BETWEEN 0 AND CASE WHEN role='CHILD' THEN 0 WHEN stage=2 THEN 8 ELSE 3 END)
);
INSERT INTO accounts(code,role,status,participating,comment_limit,dm_limit)
 VALUES('business','BIZ','ACTIVE',true,3,2);
INSERT INTO accounts(code,role) SELECT 'child_0'||n,'CHILD' FROM generate_series(1,5) n;

ALTER TABLE tasks ADD COLUMN account_code text REFERENCES accounts,
 ADD COLUMN scheduled_for timestamptz;
CREATE INDEX tasks_schedule ON tasks(account_code,scheduled_for);
ALTER TABLE audit_logs ADD COLUMN account_code text REFERENCES accounts;
CREATE VIEW simulation_outcomes AS
SELECT t.lead_id, CASE
 WHEN bool_and(r.status IS NOT DISTINCT FROM 'DONE') THEN 'DONE'
 WHEN bool_or(r.status='DONE') AND bool_or(r.status IN ('SKIPPED','NEEDS_HUMAN')) THEN 'PARTIAL_DONE'
 WHEN bool_or(r.status='NEEDS_HUMAN') THEN 'NEEDS_HUMAN'
 WHEN bool_or(r.status='SKIPPED') THEN 'SKIPPED'
 ELSE 'QUEUED' END AS status
FROM tasks t LEFT JOIN task_dry_runs r ON r.task_id=t.id
WHERE t.status='QUEUED' GROUP BY t.lead_id;
