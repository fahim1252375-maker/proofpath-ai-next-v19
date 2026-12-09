-- Phase D-Extension follow-up: strengthen publication evidence and serialize compare-set limits.
-- Migration 0026 may already exist in test environments and is intentionally left unchanged.

CREATE OR REPLACE FUNCTION enforce_catalogue_publication_evidence() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE evidence_count integer;
BEGIN
  IF NEW.status <> 'published' THEN RETURN NEW; END IF;
  IF NEW.verification_status <> 'officially_verified' THEN
    RAISE EXCEPTION 'Published catalogue records require officially_verified status' USING ERRCODE='23514';
  END IF;
  IF TG_TABLE_NAME='universities' THEN
    SELECT count(DISTINCT e.field_name) INTO evidence_count
    FROM education_field_evidence e JOIN university_sources s ON s.id=e.source_id
    WHERE e.university_id=NEW.id AND e.verification_status='officially_verified'
      AND e.checked_at >= now()-interval '365 days' AND s.source_type='official'
      AND s.freshness_status='officially_verified' AND s.checked_at >= now()-interval '365 days'
      AND s.source_use_classification <> 'prohibited'
      AND e.field_name IN ('official_name','country_code','recognition_status');
    IF evidence_count < 3 THEN
      RAISE EXCEPTION 'University publication requires current official identity, country and recognition evidence' USING ERRCODE='23514';
    END IF;
  ELSIF TG_TABLE_NAME='academic_programs' THEN
    SELECT count(DISTINCT e.field_name) INTO evidence_count
    FROM education_field_evidence e JOIN university_sources s ON s.id=e.source_id
    WHERE e.program_id=NEW.id AND e.verification_status='officially_verified'
      AND e.checked_at >= now()-interval '365 days' AND s.source_type='official'
      AND s.freshness_status='officially_verified' AND s.checked_at >= now()-interval '365 days'
      AND s.source_use_classification <> 'prohibited'
      AND e.field_name IN ('official_title','degree_level','requirements','application_url','applicant_country_eligibility')
      AND (e.entry_year IS NULL OR (NEW.entry_year IS NOT NULL AND e.entry_year=NEW.entry_year));
    IF evidence_count < 5 OR NOT EXISTS (SELECT 1 FROM universities u WHERE u.id=NEW.university_id AND u.status='published' AND u.verification_status='officially_verified') THEN
      RAISE EXCEPTION 'Program publication requires a verified parent and current official title, level, requirements, applicant-country and application evidence' USING ERRCODE='23514';
    END IF;
  ELSE
    SELECT count(DISTINCT e.field_name) INTO evidence_count
    FROM scholarship_field_evidence e JOIN scholarship_sources s ON s.id=e.source_id
    WHERE e.scholarship_id=NEW.id AND e.verification_status='officially_verified'
      AND e.checked_at >= now()-interval '365 days' AND s.source_type='official'
      AND s.freshness_status='officially_verified' AND s.checked_at >= now()-interval '365 days'
      AND s.source_use_classification <> 'prohibited'
      AND e.field_name IN ('title','country_code','degree_level','funding','application_url','deadline','applicant_country_eligibility')
      AND NEW.entry_year IS NOT NULL AND e.entry_year=NEW.entry_year;
    IF evidence_count < 7 THEN
      RAISE EXCEPTION 'Scholarship publication requires current-cycle official award, country, degree, funding, applicant-country, application URL and deadline evidence' USING ERRCODE='23514';
    END IF;
  END IF;
  RETURN NEW;
END $$;

CREATE FUNCTION enforce_comparison_set_item_limit() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE item_count integer;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended(NEW.comparison_set_id::text, 0));
  SELECT count(*) INTO item_count FROM comparison_set_items WHERE comparison_set_id=NEW.comparison_set_id;
  IF item_count >= 4 THEN
    RAISE EXCEPTION 'A comparison set can contain at most four opportunities' USING ERRCODE='23514';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER comparison_set_items_limit BEFORE INSERT ON comparison_set_items FOR EACH ROW EXECUTE FUNCTION enforce_comparison_set_item_limit();

-- Add an explicit audit finding for previously published records that lack current required evidence.
INSERT INTO catalogue_publication_audit(record_type,record_id,verification_status,finding)
SELECT 'university',u.id,u.verification_status,'Published record lacks current official identity, country and recognition evidence; retained for review and not unpublished.'
FROM universities u WHERE u.status='published' AND u.verification_status='officially_verified' AND (
  SELECT count(DISTINCT e.field_name) FROM education_field_evidence e JOIN university_sources s ON s.id=e.source_id
  WHERE e.university_id=u.id AND e.verification_status='officially_verified' AND e.checked_at>=now()-interval '365 days'
    AND s.source_type='official' AND s.freshness_status='officially_verified' AND s.checked_at>=now()-interval '365 days'
    AND s.source_use_classification<>'prohibited' AND e.field_name IN ('official_name','country_code','recognition_status'))<3
UNION ALL
SELECT 'program',p.id,p.verification_status,'Published record lacks current official identity, requirement, applicant-country or application evidence; retained for review and not unpublished.'
FROM academic_programs p WHERE p.status='published' AND p.verification_status='officially_verified' AND (
  SELECT count(DISTINCT e.field_name) FROM education_field_evidence e JOIN university_sources s ON s.id=e.source_id
  WHERE e.program_id=p.id AND e.verification_status='officially_verified' AND e.checked_at>=now()-interval '365 days'
    AND s.source_type='official' AND s.freshness_status='officially_verified' AND s.checked_at>=now()-interval '365 days'
    AND s.source_use_classification<>'prohibited' AND e.field_name IN ('official_title','degree_level','requirements','application_url','applicant_country_eligibility')
    AND (e.entry_year IS NULL OR (p.entry_year IS NOT NULL AND e.entry_year=p.entry_year)))<5
UNION ALL
SELECT 'scholarship',s.id,s.verification_status,'Published record lacks current-cycle official award, country, degree, funding, applicant-country, application URL or deadline evidence; retained for review and not unpublished.'
FROM scholarships s WHERE s.status='published' AND s.verification_status='officially_verified' AND (
  SELECT count(DISTINCT e.field_name) FROM scholarship_field_evidence e JOIN scholarship_sources src ON src.id=e.source_id
  WHERE e.scholarship_id=s.id AND e.verification_status='officially_verified' AND e.checked_at>=now()-interval '365 days'
    AND src.source_type='official' AND src.freshness_status='officially_verified' AND src.checked_at>=now()-interval '365 days'
    AND src.source_use_classification<>'prohibited' AND e.field_name IN ('title','country_code','degree_level','funding','application_url','deadline','applicant_country_eligibility')
    AND s.entry_year IS NOT NULL AND e.entry_year=s.entry_year)<7;
