ALTER TABLE leads ADD COLUMN revision integer NOT NULL DEFAULT 0,
 ADD COLUMN offer_scope jsonb, ADD COLUMN offer_mode text CHECK(offer_mode IN ('online','offline'));

CREATE TABLE tasks(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 lead_id uuid NOT NULL REFERENCES leads ON DELETE CASCADE,
 task_type text NOT NULL CHECK(task_type IN ('BIZ_READ_POST','BIZ_COMMENT','BIZ_DM','CHILD_COMMENT_WITH_PHOTO')),
 generated_text text NOT NULL DEFAULT '',
 resolved_text text NOT NULL DEFAULT '',
 selected_photo_id uuid REFERENCES project_photos ON DELETE RESTRICT,
 target_sub_scope text,
 match_confidence float8 CHECK(match_confidence BETWEEN 0 AND 1),
 match_rationale text,
 status text NOT NULL DEFAULT 'PENDING_APPROVAL' CHECK(status IN ('PENDING_APPROVAL','QUEUED','DONE','SKIPPED')),
 created_at timestamptz NOT NULL DEFAULT now(),
 CHECK ((task_type='CHILD_COMMENT_WITH_PHOTO') = (selected_photo_id IS NOT NULL)),
 UNIQUE (lead_id,selected_photo_id)
);
CREATE UNIQUE INDEX one_business_task ON tasks(lead_id,task_type) WHERE task_type <> 'CHILD_COMMENT_WITH_PHOTO';
CREATE INDEX tasks_by_lead ON tasks(lead_id);
CREATE TABLE photo_group_usage(
 photo_id uuid NOT NULL REFERENCES project_photos ON DELETE CASCADE,
 fb_group_id text NOT NULL,
 used_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(photo_id,fb_group_id,used_at)
);
