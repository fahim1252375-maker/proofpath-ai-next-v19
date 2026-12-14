-- Link a student's existing private vault documents to Pathfinder tasks.
-- Composite foreign keys prevent cross-account attachment at the database layer.
ALTER TABLE student_documents
  ADD CONSTRAINT student_documents_id_user_id_unique UNIQUE (id,user_id);

CREATE TABLE pathfinder_task_documents (
  user_id uuid NOT NULL,
  task_id uuid NOT NULL,
  document_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id,task_id),
  FOREIGN KEY (task_id,user_id) REFERENCES pathfinder_tasks(id,user_id) ON DELETE CASCADE,
  FOREIGN KEY (document_id,user_id) REFERENCES student_documents(id,user_id) ON DELETE CASCADE
);
CREATE INDEX pathfinder_task_documents_document_idx ON pathfinder_task_documents(user_id,document_id);
