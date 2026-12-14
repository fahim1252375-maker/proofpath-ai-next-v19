ALTER TABLE student_documents
  DROP CONSTRAINT student_documents_storage_provider_check,
  DROP CONSTRAINT student_documents_storage_location_check,
  ADD CONSTRAINT student_documents_storage_provider_check
    CHECK (storage_provider IN ('postgres','s3','filesystem')),
  ADD CONSTRAINT student_documents_storage_location_check CHECK (
    (storage_provider='postgres' AND object_key IS NULL AND content IS NOT NULL)
    OR (storage_provider IN ('s3','filesystem') AND object_key IS NOT NULL AND content IS NULL)
  );

ALTER TABLE student_document_versions
  DROP CONSTRAINT student_document_versions_storage_provider_check,
  DROP CONSTRAINT student_document_versions_storage_location_check,
  ADD CONSTRAINT student_document_versions_storage_provider_check
    CHECK (storage_provider IN ('postgres','s3','filesystem')),
  ADD CONSTRAINT student_document_versions_storage_location_check CHECK (
    (storage_provider='postgres' AND object_key IS NULL AND content IS NOT NULL)
    OR (storage_provider IN ('s3','filesystem') AND object_key IS NOT NULL AND content IS NULL)
  );

ALTER TABLE document_object_deletion_jobs
  ADD COLUMN storage_provider text NOT NULL DEFAULT 's3'
    CHECK (storage_provider IN ('s3','filesystem'));

CREATE OR REPLACE FUNCTION enqueue_private_document_object_deletion() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.storage_provider IN ('s3','filesystem') AND OLD.object_key IS NOT NULL THEN
    -- Keep the provider with the immutable key so later configuration changes
    -- cannot send a local development object to an S3 endpoint (or vice versa).
    INSERT INTO document_object_deletion_jobs(user_id,object_key,storage_provider)
    VALUES(NULL,OLD.object_key,OLD.storage_provider)
    ON CONFLICT(object_key) DO NOTHING;
  END IF;
  RETURN OLD;
END;
$$;

COMMENT ON COLUMN student_documents.storage_provider IS 'filesystem is development-only and must never be enabled in production.';
COMMENT ON COLUMN student_document_versions.storage_provider IS 'filesystem is development-only and must never be enabled in production.';
