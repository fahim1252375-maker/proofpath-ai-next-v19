CREATE TABLE country_visa_guidance_sources (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  country_code char(2) NOT NULL CHECK (country_code ~ '^[A-Z]{2}$'),
  source_title text NOT NULL CHECK (length(btrim(source_title)) BETWEEN 2 AND 240),
  official_organization text NOT NULL CHECK (length(btrim(official_organization)) BETWEEN 2 AND 180),
  source_url text NOT NULL CHECK (source_url ~ '^https://'),
  guidance_summary text NOT NULL CHECK (length(btrim(guidance_summary)) BETWEEN 80 AND 4000),
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published','archived')),
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  reviewed_by uuid REFERENCES users(id) ON DELETE SET NULL,
  reviewer_note text,
  source_checked_at timestamptz,
  next_review_at timestamptz,
  published_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(country_code,source_url),
  CHECK (status<>'published' OR (reviewed_by IS NOT NULL AND reviewer_note IS NOT NULL AND length(btrim(reviewer_note))>=20 AND source_checked_at IS NOT NULL AND next_review_at IS NOT NULL AND published_at IS NOT NULL))
);
CREATE INDEX country_visa_guidance_lookup_idx ON country_visa_guidance_sources(country_code,next_review_at)
  WHERE status='published';
CREATE INDEX country_visa_guidance_review_idx ON country_visa_guidance_sources(status,country_code,created_at)
  WHERE status<>'archived';

CREATE TABLE country_visa_guidance_events (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  source_id uuid NOT NULL REFERENCES country_visa_guidance_sources(id) ON DELETE CASCADE,
  actor_id uuid REFERENCES users(id) ON DELETE SET NULL,
  event_type text NOT NULL CHECK (event_type IN ('candidate_created','published','revised','archived')),
  from_status text CHECK (from_status IS NULL OR from_status IN ('draft','published','archived')),
  to_status text NOT NULL CHECK (to_status IN ('draft','published','archived')),
  summary text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX country_visa_guidance_events_history_idx ON country_visa_guidance_events(source_id,id);

CREATE FUNCTION prevent_country_visa_guidance_event_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP='DELETE' AND pg_trigger_depth()>1 THEN RETURN OLD; END IF;
  RAISE EXCEPTION 'Visa guidance review history is append-only' USING ERRCODE='55000';
END;
$$;
CREATE TRIGGER country_visa_guidance_events_append_only
  BEFORE UPDATE OR DELETE ON country_visa_guidance_events
  FOR EACH ROW EXECUTE FUNCTION prevent_country_visa_guidance_event_mutation();
