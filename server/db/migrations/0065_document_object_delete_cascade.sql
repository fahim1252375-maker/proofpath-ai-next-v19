CREATE FUNCTION enqueue_private_document_object_deletion() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.storage_provider='s3' AND OLD.object_key IS NOT NULL THEN
    INSERT INTO document_object_deletion_jobs(user_id,object_key)
    VALUES(OLD.user_id,OLD.object_key)
    ON CONFLICT(object_key) DO NOTHING;
  END IF;
  RETURN OLD;
END;
$$;
CREATE TRIGGER student_documents_enqueue_object_delete
  BEFORE DELETE ON student_documents
  FOR EACH ROW EXECUTE FUNCTION enqueue_private_document_object_deletion();

CREATE TRIGGER student_document_versions_enqueue_object_delete
  BEFORE DELETE ON student_document_versions
  FOR EACH ROW EXECUTE FUNCTION enqueue_private_document_object_deletion();
