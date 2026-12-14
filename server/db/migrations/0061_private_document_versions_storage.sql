ALTER TABLE student_document_versions
  ALTER COLUMN content DROP NOT NULL,
  ADD COLUMN storage_provider text NOT NULL DEFAULT 'postgres' CHECK (storage_provider IN ('postgres','s3')),
  ADD COLUMN object_key text,
  ADD CONSTRAINT student_document_versions_storage_location_check CHECK (
    (storage_provider='postgres' AND object_key IS NULL AND content IS NOT NULL)
    OR (storage_provider='s3' AND object_key IS NOT NULL AND content IS NULL)
  );
CREATE UNIQUE INDEX student_document_versions_object_key_unique ON student_document_versions(object_key) WHERE object_key IS NOT NULL;
