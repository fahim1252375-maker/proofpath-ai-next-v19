ALTER TABLE notifications ADD CONSTRAINT notifications_id_user_id_unique UNIQUE(id,user_id);

CREATE TABLE notification_email_outbox (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  notification_id uuid NOT NULL,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','sending','accepted','failed','suppressed')),
  provider text,
  provider_message_id text,
  idempotency_key text NOT NULL UNIQUE,
  attempt_count integer NOT NULL DEFAULT 0 CHECK (attempt_count BETWEEN 0 AND 8),
  next_retry_at timestamptz,
  last_error_code text CHECK (last_error_code IS NULL OR length(last_error_code)<=40),
  lease_started_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY(notification_id,user_id) REFERENCES notifications(id,user_id) ON DELETE CASCADE,
  UNIQUE(notification_id),
  CHECK ((status='sending')=(lease_started_at IS NOT NULL)),
  CHECK (status<>'failed' OR last_error_code IS NOT NULL)
);
CREATE INDEX notification_email_outbox_queue_idx ON notification_email_outbox(next_retry_at,created_at) WHERE status IN ('pending','failed');
CREATE INDEX notification_email_outbox_lease_idx ON notification_email_outbox(lease_started_at) WHERE status='sending';

CREATE FUNCTION enqueue_opted_in_notification_email() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM user_preferences WHERE user_id=NEW.user_id AND email_notifications=true) THEN
    INSERT INTO notification_email_outbox(notification_id,user_id,idempotency_key)
    VALUES(NEW.id,NEW.user_id,'notification/'||NEW.user_id||'/'||NEW.id)
    ON CONFLICT(notification_id) DO NOTHING;
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER notification_email_enqueue_after_insert
  AFTER INSERT ON notifications
  FOR EACH ROW EXECUTE FUNCTION enqueue_opted_in_notification_email();
