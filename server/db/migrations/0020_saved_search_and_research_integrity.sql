CREATE OR REPLACE FUNCTION normalize_research_url(value text)
RETURNS text
LANGUAGE plpgsql
IMMUTABLE
STRICT
AS $$
DECLARE
  parts text[];
  protocol text;
  authority text;
  remainder text;
  pathname text;
  query_string text;
  query_position integer;
BEGIN
  parts := regexp_match(btrim(value), '^(https?)://([^/?#]+)([^#]*)(#.*)?$', 'i');
  IF parts IS NULL THEN
    RETURN btrim(value);
  END IF;

  protocol := lower(parts[1]);
  authority := lower(parts[2]);
  remainder := coalesce(parts[3], '');
  IF protocol = 'http' THEN
    authority := regexp_replace(authority, ':80$', '');
  ELSE
    authority := regexp_replace(authority, ':443$', '');
  END IF;

  query_position := position('?' IN remainder);
  IF query_position = 1 THEN
    pathname := '/';
    query_string := remainder;
  ELSIF query_position > 1 THEN
    pathname := substring(remainder FROM 1 FOR query_position - 1);
    query_string := substring(remainder FROM query_position);
  ELSE
    pathname := remainder;
    query_string := '';
  END IF;

  IF pathname = '' THEN
    pathname := '/';
  ELSE
    WHILE length(pathname) > 1 AND right(pathname, 1) = '/' LOOP
      pathname := left(pathname, length(pathname) - 1);
    END LOOP;
  END IF;

  RETURN protocol || '://' || authority || pathname || query_string;
END;
$$;

ALTER TABLE research_items
  ADD COLUMN normalized_url text GENERATED ALWAYS AS (normalize_research_url(url)) STORED;

CREATE UNIQUE INDEX research_items_user_normalized_url_key
  ON research_items(user_id, normalized_url);

ALTER TABLE saved_searches
  ADD COLUMN search_type text NOT NULL DEFAULT 'opportunities',
  ADD COLUMN sort_order text NOT NULL DEFAULT 'deadline',
  ADD COLUMN search_config jsonb NOT NULL DEFAULT '{}'::jsonb;

ALTER TABLE saved_searches
  ADD CONSTRAINT saved_searches_type_check
    CHECK (search_type IN ('opportunities', 'scholarships', 'universities', 'programs')),
  ADD CONSTRAINT saved_searches_config_object_check
    CHECK (jsonb_typeof(search_config) = 'object');

UPDATE saved_searches
SET search_config = jsonb_strip_nulls(jsonb_build_object(
  'q', NULLIF(query_text, ''),
  'category', NULLIF(category, ''),
  'country', country_code,
  'degree', NULLIF(degree_level, ''),
  'subject', NULLIF(subject, ''),
  'sort', sort_order
));

CREATE INDEX saved_searches_user_type_idx
  ON saved_searches(user_id, search_type, created_at DESC);
