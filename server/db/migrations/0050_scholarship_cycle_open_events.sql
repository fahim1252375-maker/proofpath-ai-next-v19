-- Persist actual scholarship cycle transitions to open. Notification jobs use
-- these rows instead of inferring a reopening from the current cycle status.
CREATE TABLE scholarship_cycle_open_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cycle_id uuid NOT NULL REFERENCES scholarship_cycles(id) ON DELETE CASCADE,
  source_id uuid NOT NULL REFERENCES scholarship_sources(id) ON DELETE CASCADE,
  event_type text NOT NULL CHECK (event_type IN ('first_observed_open','opened','reopened')),
  previous_status text CHECK (previous_status IS NULL OR previous_status IN ('announced','upcoming','open','closed','cancelled','unknown')),
  occurred_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((event_type='first_observed_open' AND previous_status IS NULL) OR (event_type IN ('opened','reopened') AND previous_status IS NOT NULL AND previous_status<>'open'))
);
CREATE INDEX scholarship_cycle_open_events_cycle_idx ON scholarship_cycle_open_events(cycle_id,occurred_at DESC);
CREATE INDEX scholarship_cycle_open_events_source_idx ON scholarship_cycle_open_events(source_id,occurred_at DESC);

CREATE FUNCTION record_scholarship_cycle_open_event() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP='INSERT' AND NEW.cycle_status='open' THEN
    INSERT INTO scholarship_cycle_open_events(cycle_id,source_id,event_type)
    VALUES(NEW.id,NEW.source_id,'first_observed_open');
  ELSIF TG_OP='UPDATE' AND OLD.cycle_status<>'open' AND NEW.cycle_status='open' THEN
    INSERT INTO scholarship_cycle_open_events(cycle_id,source_id,event_type,previous_status)
    VALUES(NEW.id,NEW.source_id,CASE WHEN OLD.cycle_status IN ('closed','cancelled') THEN 'reopened' ELSE 'opened' END,OLD.cycle_status);
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER scholarship_cycle_open_event_after_write
  AFTER INSERT OR UPDATE OF cycle_status ON scholarship_cycles
  FOR EACH ROW EXECUTE FUNCTION record_scholarship_cycle_open_event();

CREATE FUNCTION prevent_scholarship_cycle_open_event_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP='DELETE' AND pg_trigger_depth()>1 THEN RETURN OLD; END IF;
  RAISE EXCEPTION 'Scholarship cycle open history is append-only' USING ERRCODE='55000';
END;
$$;
CREATE TRIGGER scholarship_cycle_open_events_append_only
  BEFORE UPDATE OR DELETE ON scholarship_cycle_open_events
  FOR EACH ROW EXECUTE FUNCTION prevent_scholarship_cycle_open_event_mutation();
