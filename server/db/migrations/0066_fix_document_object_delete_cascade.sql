CREATE OR REPLACE FUNCTION enqueue_private_document_object_deletion() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.storage_provider='s3' AND OLD.object_key IS NOT NULL THEN
    -- NULL user ownership avoids a foreign-key race during user account cascade.
    -- Object keys carry no user data and are sufficient for lifecycle deletion.
    INSERT INTO document_object_deletion_jobs(user_id,object_key)
    VALUES(NULL,OLD.object_key)
    ON CONFLICT(object_key) DO NOTHING;
  END IF;
  RETURN OLD;
END;
$$;
