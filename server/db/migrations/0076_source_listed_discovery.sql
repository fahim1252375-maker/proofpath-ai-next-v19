-- A separate, explicitly unverified discovery dataset. These records never
-- enter the verified catalogue tables, reviewer ledger, or Copilot evidence.
CREATE TABLE source_listed_discovery_releases (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  release_key text NOT NULL UNIQUE CHECK (release_key ~ '^[a-z0-9][a-z0-9-]{2,100}$'),
  manifest_sha256 char(64) NOT NULL CHECK (manifest_sha256 ~ '^[a-f0-9]{64}$'),
  content_sha256 char(64) NOT NULL CHECK (content_sha256 ~ '^[a-f0-9]{64}$'),
  state text NOT NULL DEFAULT 'prepared' CHECK (state IN ('prepared','published','withdrawn')),
  manifest jsonb NOT NULL CHECK (jsonb_typeof(manifest) = 'object'),
  counts jsonb NOT NULL CHECK (jsonb_typeof(counts) = 'object'),
  record_count integer NOT NULL CHECK (record_count >= 0),
  prepared_at timestamptz NOT NULL DEFAULT now(),
  prepared_by uuid REFERENCES users(id) ON DELETE SET NULL,
  published_at timestamptz,
  published_by uuid REFERENCES users(id) ON DELETE RESTRICT,
  withdrawn_at timestamptz,
  CHECK (
    coalesce((counts->>'universities')::integer,0)
    + coalesce((counts->>'programmes')::integer,0)
    + coalesce((counts->>'scholarships')::integer,0) = record_count
  ),
  CHECK (state <> 'published' OR (published_at IS NOT NULL AND published_by IS NOT NULL)),
  CHECK (state <> 'prepared' OR (published_at IS NULL AND published_by IS NULL AND withdrawn_at IS NULL)),
  CHECK (state <> 'withdrawn' OR withdrawn_at IS NOT NULL)
);

CREATE UNIQUE INDEX source_listed_single_published_release_idx
  ON source_listed_discovery_releases(state)
  WHERE state = 'published';

CREATE TABLE source_listed_discovery_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  release_id uuid NOT NULL REFERENCES source_listed_discovery_releases(id) ON DELETE RESTRICT,
  record_key text NOT NULL CHECK (char_length(record_key) BETWEEN 2 AND 240),
  entity_type text NOT NULL CHECK (entity_type IN ('university','programme','scholarship')),
  display_name text NOT NULL CHECK (char_length(btrim(display_name)) BETWEEN 2 AND 300),
  country_code char(2) CHECK (country_code IS NULL OR country_code ~ '^[A-Z]{2}$'),
  institution_name text CHECK (institution_name IS NULL OR char_length(institution_name) <= 240),
  degree_level text CHECK (degree_level IS NULL OR char_length(degree_level) <= 100),
  subject text CHECK (subject IS NULL OR char_length(subject) <= 160),
  city text CHECK (city IS NULL OR char_length(city) <= 160),
  region text CHECK (region IS NULL OR char_length(region) <= 160),
  source_url text NOT NULL CHECK (source_url ~ '^https://'),
  source_publisher text NOT NULL CHECK (char_length(btrim(source_publisher)) BETWEEN 2 AND 240),
  source_retrieved_at date NOT NULL,
  source_sha256 char(64) NOT NULL CHECK (source_sha256 ~ '^[a-f0-9]{64}$'),
  related_university_id uuid,
  source_listed boolean NOT NULL DEFAULT true CHECK (source_listed),
  independently_verified boolean NOT NULL DEFAULT false CHECK (NOT independently_verified),
  imported_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (release_id,entity_type,record_key),
  UNIQUE (release_id,id),
  FOREIGN KEY (release_id,related_university_id)
    REFERENCES source_listed_discovery_records(release_id,id) ON DELETE RESTRICT,
  CHECK ((entity_type = 'programme') = (related_university_id IS NOT NULL))
);

CREATE INDEX source_listed_discovery_public_search_idx
  ON source_listed_discovery_records(release_id,entity_type,lower(display_name));
CREATE INDEX source_listed_discovery_country_idx
  ON source_listed_discovery_records(release_id,country_code,entity_type);
CREATE INDEX source_listed_discovery_parent_idx
  ON source_listed_discovery_records(release_id,related_university_id)
  WHERE related_university_id IS NOT NULL;

CREATE FUNCTION enforce_source_listed_programme_parent() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.entity_type = 'programme' AND NOT EXISTS (
    SELECT 1 FROM source_listed_discovery_records parent
    WHERE parent.release_id = NEW.release_id
      AND parent.id = NEW.related_university_id
      AND parent.entity_type = 'university'
  ) THEN
    RAISE EXCEPTION 'Source-listed programme parent must be a university in the same release';
  END IF;
  IF NEW.entity_type <> 'programme' AND NEW.related_university_id IS NOT NULL THEN
    RAISE EXCEPTION 'Only source-listed programmes may reference a university parent';
  END IF;
  RETURN NEW;
END;
$$;

CREATE CONSTRAINT TRIGGER source_listed_programme_parent_check
  AFTER INSERT OR UPDATE OF entity_type,release_id,related_university_id
  ON source_listed_discovery_records
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION enforce_source_listed_programme_parent();
