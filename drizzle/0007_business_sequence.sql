ALTER TABLE task_dry_runs DROP CONSTRAINT task_dry_runs_status_check;
ALTER TABLE task_dry_runs ADD CONSTRAINT task_dry_runs_status_check
 CHECK (status IN ('STARTED','DONE','NEEDS_HUMAN','SKIPPED'));

-- Only a confirmed predecessor can release a dependent task.
CREATE VIEW ready_simulations AS
SELECT t.id,t.lead_id,t.task_type,t.created_at
FROM tasks t JOIN leads l ON l.id=t.lead_id
WHERE l.status='QUEUED' AND t.status='QUEUED'
 AND NOT EXISTS (SELECT 1 FROM task_dry_runs r WHERE r.task_id=t.id)
 AND (t.task_type='BIZ_READ_POST' OR EXISTS (
   SELECT 1 FROM tasks previous JOIN task_dry_runs r ON r.task_id=previous.id
   WHERE previous.lead_id=t.lead_id AND previous.status='QUEUED'
     AND previous.task_type=CASE t.task_type WHEN 'BIZ_COMMENT' THEN 'BIZ_READ_POST'
       WHEN 'BIZ_DM' THEN 'BIZ_COMMENT' WHEN 'CHILD_COMMENT_WITH_PHOTO' THEN 'BIZ_COMMENT' END
     AND r.status='DONE' AND r.verification_json @> '{"confirmed":true}'::jsonb
 ));
