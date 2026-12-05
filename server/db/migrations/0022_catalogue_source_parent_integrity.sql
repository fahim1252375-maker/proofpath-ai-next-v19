-- Phase D prerequisite: bind evidence and source links to their exact catalogue parent.
-- Helper predicates allow a programme fact to use either its programme page or the owning institution page.
CREATE FUNCTION catalogue_education_source_matches_program(p_source_id uuid, p_program_id uuid)
RETURNS boolean LANGUAGE sql STABLE AS $$
  SELECT EXISTS (
    SELECT 1
    FROM university_sources s
    JOIN academic_programs p ON p.id = p_program_id
    WHERE s.id = p_source_id
      AND (s.program_id = p.id OR (s.program_id IS NULL AND s.university_id = p.university_id))
  )
$$;

CREATE FUNCTION catalogue_education_source_matches_university(p_source_id uuid, p_university_id uuid)
RETURNS boolean LANGUAGE sql STABLE AS $$
  SELECT EXISTS (
    SELECT 1 FROM university_sources s
    WHERE s.id = p_source_id
      AND (s.university_id = p_university_id OR EXISTS (
        SELECT 1 FROM academic_programs p
        WHERE p.id = s.program_id AND p.university_id = p_university_id
      ))
  )
$$;

CREATE FUNCTION catalogue_scholarship_source_matches_award(p_source_id uuid, p_scholarship_id uuid)
RETURNS boolean LANGUAGE sql STABLE AS $$
  SELECT EXISTS (
    SELECT 1 FROM scholarship_sources s
    WHERE s.id = p_source_id AND s.scholarship_id = p_scholarship_id
  )
$$;

CREATE FUNCTION validate_catalogue_source_parent()
RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  expected_scholarship_id uuid;
  route_program_id uuid;
  route_cycle_id uuid;
  route_family text;
BEGIN
  IF TG_TABLE_NAME = 'university_aliases' OR TG_TABLE_NAME = 'university_external_identifiers' THEN
    IF NEW.source_id IS NOT NULL AND NOT catalogue_education_source_matches_university(NEW.source_id, NEW.university_id) THEN
      RAISE EXCEPTION 'source % does not support university %', NEW.source_id, NEW.university_id USING ERRCODE='23514';
    END IF;
  ELSIF TG_TABLE_NAME = 'admission_requirements' OR TG_TABLE_NAME = 'education_field_evidence' THEN
    IF NEW.program_id IS NOT NULL AND NOT catalogue_education_source_matches_program(NEW.source_id, NEW.program_id) THEN
      RAISE EXCEPTION 'source % does not support programme %', NEW.source_id, NEW.program_id USING ERRCODE='23514';
    ELSIF NEW.university_id IS NOT NULL AND NOT catalogue_education_source_matches_university(NEW.source_id, NEW.university_id) THEN
      RAISE EXCEPTION 'source % does not support university %', NEW.source_id, NEW.university_id USING ERRCODE='23514';
    END IF;
  ELSIF TG_TABLE_NAME = 'application_portals' THEN
    IF NEW.program_id IS NOT NULL AND NOT catalogue_education_source_matches_program(NEW.source_id, NEW.program_id) THEN
      RAISE EXCEPTION 'source % does not support programme portal %', NEW.source_id, NEW.program_id USING ERRCODE='23514';
    ELSIF NEW.university_id IS NOT NULL AND NOT catalogue_education_source_matches_university(NEW.source_id, NEW.university_id) THEN
      RAISE EXCEPTION 'source % does not support university portal %', NEW.source_id, NEW.university_id USING ERRCODE='23514';
    END IF;
  ELSIF TG_TABLE_NAME = 'scholarship_requirements' OR TG_TABLE_NAME = 'scholarship_field_evidence' THEN
    IF NOT catalogue_scholarship_source_matches_award(NEW.source_id, NEW.scholarship_id) THEN
      RAISE EXCEPTION 'source % does not support scholarship %', NEW.source_id, NEW.scholarship_id USING ERRCODE='23514';
    END IF;
  ELSIF TG_TABLE_NAME = 'programme_qualification_equivalencies' THEN
    IF NOT catalogue_education_source_matches_program(NEW.source_id, NEW.program_id) THEN
      RAISE EXCEPTION 'source % does not support qualification equivalency for programme %', NEW.source_id, NEW.program_id USING ERRCODE='23514';
    END IF;
  ELSIF TG_TABLE_NAME = 'scholarship_cycles' THEN
    SELECT st.scholarship_id INTO expected_scholarship_id FROM scholarship_tracks st WHERE st.id=NEW.track_id;
    IF expected_scholarship_id IS NULL OR NOT catalogue_scholarship_source_matches_award(NEW.source_id, expected_scholarship_id) THEN
      RAISE EXCEPTION 'source % does not support scholarship track %', NEW.source_id, NEW.track_id USING ERRCODE='23514';
    END IF;
  ELSIF TG_TABLE_NAME = 'scholarship_funding_components' THEN
    SELECT st.scholarship_id INTO expected_scholarship_id
    FROM scholarship_cycles c JOIN scholarship_tracks st ON st.id=c.track_id WHERE c.id=NEW.cycle_id;
    IF expected_scholarship_id IS NULL OR NOT catalogue_scholarship_source_matches_award(NEW.source_id, expected_scholarship_id) THEN
      RAISE EXCEPTION 'source % does not support funding component for cycle %', NEW.source_id, NEW.cycle_id USING ERRCODE='23514';
    END IF;
  ELSIF TG_TABLE_NAME = 'catalogue_eligibility_rules' THEN
    IF NEW.program_id IS NOT NULL AND NOT catalogue_education_source_matches_program(NEW.education_source_id, NEW.program_id) THEN
      RAISE EXCEPTION 'education source does not support programme eligibility rule %', NEW.program_id USING ERRCODE='23514';
    ELSIF NEW.scholarship_track_id IS NOT NULL THEN
      SELECT scholarship_id INTO expected_scholarship_id FROM scholarship_tracks WHERE id=NEW.scholarship_track_id;
      IF expected_scholarship_id IS NULL OR NOT catalogue_scholarship_source_matches_award(NEW.scholarship_source_id, expected_scholarship_id) THEN
        RAISE EXCEPTION 'scholarship source does not support track eligibility rule %', NEW.scholarship_track_id USING ERRCODE='23514';
      END IF;
    END IF;
  ELSIF TG_TABLE_NAME = 'catalogue_application_routes' THEN
    IF NEW.program_id IS NOT NULL AND NOT catalogue_education_source_matches_program(NEW.education_source_id, NEW.program_id) THEN
      RAISE EXCEPTION 'education source does not support programme application route %', NEW.program_id USING ERRCODE='23514';
    ELSIF NEW.scholarship_cycle_id IS NOT NULL THEN
      SELECT st.scholarship_id INTO expected_scholarship_id FROM scholarship_cycles c JOIN scholarship_tracks st ON st.id=c.track_id WHERE c.id=NEW.scholarship_cycle_id;
      IF expected_scholarship_id IS NULL OR NOT catalogue_scholarship_source_matches_award(NEW.scholarship_source_id, expected_scholarship_id) THEN
        RAISE EXCEPTION 'scholarship source does not support cycle application route %', NEW.scholarship_cycle_id USING ERRCODE='23514';
      END IF;
    END IF;
  ELSIF TG_TABLE_NAME = 'catalogue_application_deadlines' THEN
    SELECT r.program_id, r.scholarship_cycle_id, r.source_family INTO route_program_id, route_cycle_id, route_family
    FROM catalogue_application_routes r WHERE r.id=NEW.route_id;
    IF NOT FOUND OR route_family IS DISTINCT FROM NEW.source_family THEN
      RAISE EXCEPTION 'deadline source family must match its application route' USING ERRCODE='23514';
    ELSIF route_program_id IS NOT NULL AND NOT catalogue_education_source_matches_program(NEW.education_source_id, route_program_id) THEN
      RAISE EXCEPTION 'education source does not support route deadline %', NEW.route_id USING ERRCODE='23514';
    ELSIF route_cycle_id IS NOT NULL THEN
      SELECT st.scholarship_id INTO expected_scholarship_id FROM scholarship_cycles c JOIN scholarship_tracks st ON st.id=c.track_id WHERE c.id=route_cycle_id;
      IF expected_scholarship_id IS NULL OR NOT catalogue_scholarship_source_matches_award(NEW.scholarship_source_id, expected_scholarship_id) THEN
        RAISE EXCEPTION 'scholarship source does not support route deadline %', NEW.route_id USING ERRCODE='23514';
      END IF;
    END IF;
  END IF;
  RETURN NEW;
END
$$;

CREATE TRIGGER university_aliases_source_parent BEFORE INSERT OR UPDATE OF university_id, source_id ON university_aliases FOR EACH ROW EXECUTE FUNCTION validate_catalogue_source_parent();
CREATE TRIGGER university_external_identifiers_source_parent BEFORE INSERT OR UPDATE OF university_id, source_id ON university_external_identifiers FOR EACH ROW EXECUTE FUNCTION validate_catalogue_source_parent();
CREATE TRIGGER admission_requirements_source_parent BEFORE INSERT OR UPDATE OF university_id, program_id, source_id ON admission_requirements FOR EACH ROW EXECUTE FUNCTION validate_catalogue_source_parent();
CREATE TRIGGER education_field_evidence_source_parent BEFORE INSERT OR UPDATE OF university_id, program_id, source_id ON education_field_evidence FOR EACH ROW EXECUTE FUNCTION validate_catalogue_source_parent();
CREATE TRIGGER application_portals_source_parent BEFORE INSERT OR UPDATE OF university_id, program_id, source_id ON application_portals FOR EACH ROW EXECUTE FUNCTION validate_catalogue_source_parent();
CREATE TRIGGER scholarship_requirements_source_parent BEFORE INSERT OR UPDATE OF scholarship_id, source_id ON scholarship_requirements FOR EACH ROW EXECUTE FUNCTION validate_catalogue_source_parent();
CREATE TRIGGER scholarship_field_evidence_source_parent BEFORE INSERT OR UPDATE OF scholarship_id, source_id ON scholarship_field_evidence FOR EACH ROW EXECUTE FUNCTION validate_catalogue_source_parent();
CREATE TRIGGER programme_qualification_equivalencies_source_parent BEFORE INSERT OR UPDATE OF program_id, source_id ON programme_qualification_equivalencies FOR EACH ROW EXECUTE FUNCTION validate_catalogue_source_parent();
CREATE TRIGGER scholarship_cycles_source_parent BEFORE INSERT OR UPDATE OF track_id, source_id ON scholarship_cycles FOR EACH ROW EXECUTE FUNCTION validate_catalogue_source_parent();
CREATE TRIGGER scholarship_funding_components_source_parent BEFORE INSERT OR UPDATE OF cycle_id, source_id ON scholarship_funding_components FOR EACH ROW EXECUTE FUNCTION validate_catalogue_source_parent();
CREATE TRIGGER catalogue_eligibility_rules_source_parent BEFORE INSERT OR UPDATE OF program_id, scholarship_track_id, education_source_id, scholarship_source_id ON catalogue_eligibility_rules FOR EACH ROW EXECUTE FUNCTION validate_catalogue_source_parent();
CREATE TRIGGER catalogue_application_routes_source_parent BEFORE INSERT OR UPDATE OF program_id, scholarship_cycle_id, education_source_id, scholarship_source_id ON catalogue_application_routes FOR EACH ROW EXECUTE FUNCTION validate_catalogue_source_parent();
CREATE TRIGGER catalogue_application_deadlines_source_parent BEFORE INSERT OR UPDATE OF route_id, source_family, education_source_id, scholarship_source_id ON catalogue_application_deadlines FOR EACH ROW EXECUTE FUNCTION validate_catalogue_source_parent();

-- Prevent moving a program/award/source to a different owner after facts cite it.
CREATE FUNCTION protect_catalogue_evidence_parent_change()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_TABLE_NAME='academic_programs' AND NEW.university_id IS DISTINCT FROM OLD.university_id THEN
    IF EXISTS (SELECT 1 FROM education_field_evidence e WHERE e.program_id=OLD.id)
       OR EXISTS (SELECT 1 FROM admission_requirements r WHERE r.program_id=OLD.id)
       OR EXISTS (SELECT 1 FROM application_portals p WHERE p.program_id=OLD.id)
       OR EXISTS (SELECT 1 FROM programme_qualification_equivalencies q WHERE q.program_id=OLD.id)
       OR EXISTS (SELECT 1 FROM catalogue_eligibility_rules r WHERE r.program_id=OLD.id)
       OR EXISTS (SELECT 1 FROM catalogue_application_routes r WHERE r.program_id=OLD.id) THEN
      RAISE EXCEPTION 'cannot reassign programme % after evidence or routes have been attached', OLD.id USING ERRCODE='23514';
    END IF;
  ELSIF TG_TABLE_NAME='scholarship_tracks' AND NEW.scholarship_id IS DISTINCT FROM OLD.scholarship_id THEN
    IF EXISTS (SELECT 1 FROM scholarship_cycles c WHERE c.track_id=OLD.id)
       OR EXISTS (SELECT 1 FROM catalogue_eligibility_rules r WHERE r.scholarship_track_id=OLD.id) THEN
      RAISE EXCEPTION 'cannot reassign scholarship track % after cycles or eligibility rules exist', OLD.id USING ERRCODE='23514';
    END IF;
  ELSIF TG_TABLE_NAME='scholarship_cycles' AND NEW.track_id IS DISTINCT FROM OLD.track_id THEN
    IF EXISTS (SELECT 1 FROM scholarship_funding_components f WHERE f.cycle_id=OLD.id)
       OR EXISTS (SELECT 1 FROM catalogue_application_routes r WHERE r.scholarship_cycle_id=OLD.id) THEN
      RAISE EXCEPTION 'cannot reassign scholarship cycle % after funding or routes exist', OLD.id USING ERRCODE='23514';
    END IF;
  ELSIF TG_TABLE_NAME='catalogue_application_routes' AND (NEW.program_id,NEW.scholarship_cycle_id,NEW.source_family,NEW.education_source_id,NEW.scholarship_source_id) IS DISTINCT FROM (OLD.program_id,OLD.scholarship_cycle_id,OLD.source_family,OLD.education_source_id,OLD.scholarship_source_id) THEN
    IF EXISTS (SELECT 1 FROM catalogue_application_deadlines d WHERE d.route_id=OLD.id) THEN
      RAISE EXCEPTION 'cannot reassign application route % after deadlines exist', OLD.id USING ERRCODE='23514';
    END IF;
  ELSIF TG_TABLE_NAME='university_sources' AND (NEW.university_id,NEW.program_id) IS DISTINCT FROM (OLD.university_id,OLD.program_id) THEN
    IF EXISTS (SELECT 1 FROM university_aliases a WHERE a.source_id=OLD.id)
       OR EXISTS (SELECT 1 FROM university_external_identifiers i WHERE i.source_id=OLD.id)
       OR EXISTS (SELECT 1 FROM admission_requirements r WHERE r.source_id=OLD.id)
       OR EXISTS (SELECT 1 FROM education_field_evidence e WHERE e.source_id=OLD.id)
       OR EXISTS (SELECT 1 FROM application_portals p WHERE p.source_id=OLD.id)
       OR EXISTS (SELECT 1 FROM programme_qualification_equivalencies q WHERE q.source_id=OLD.id)
       OR EXISTS (SELECT 1 FROM catalogue_eligibility_rules r WHERE r.education_source_id=OLD.id)
       OR EXISTS (SELECT 1 FROM catalogue_application_routes r WHERE r.education_source_id=OLD.id)
       OR EXISTS (SELECT 1 FROM catalogue_application_deadlines d WHERE d.education_source_id=OLD.id) THEN
      RAISE EXCEPTION 'cannot reassign university source % after facts cite it', OLD.id USING ERRCODE='23514';
    END IF;
  ELSIF TG_TABLE_NAME='scholarship_sources' AND NEW.scholarship_id IS DISTINCT FROM OLD.scholarship_id THEN
    IF EXISTS (SELECT 1 FROM scholarship_requirements r WHERE r.source_id=OLD.id)
       OR EXISTS (SELECT 1 FROM scholarship_field_evidence e WHERE e.source_id=OLD.id)
       OR EXISTS (SELECT 1 FROM scholarship_cycles c WHERE c.source_id=OLD.id)
       OR EXISTS (SELECT 1 FROM scholarship_funding_components f WHERE f.source_id=OLD.id)
       OR EXISTS (SELECT 1 FROM catalogue_eligibility_rules r WHERE r.scholarship_source_id=OLD.id)
       OR EXISTS (SELECT 1 FROM catalogue_application_routes r WHERE r.scholarship_source_id=OLD.id)
       OR EXISTS (SELECT 1 FROM catalogue_application_deadlines d WHERE d.scholarship_source_id=OLD.id) THEN
      RAISE EXCEPTION 'cannot reassign scholarship source % after facts cite it', OLD.id USING ERRCODE='23514';
    END IF;
  END IF;
  RETURN NEW;
END
$$;
CREATE TRIGGER academic_programs_evidence_parent_guard BEFORE UPDATE OF university_id ON academic_programs FOR EACH ROW EXECUTE FUNCTION protect_catalogue_evidence_parent_change();
CREATE TRIGGER scholarship_tracks_evidence_parent_guard BEFORE UPDATE OF scholarship_id ON scholarship_tracks FOR EACH ROW EXECUTE FUNCTION protect_catalogue_evidence_parent_change();
CREATE TRIGGER scholarship_cycles_evidence_parent_guard BEFORE UPDATE OF track_id ON scholarship_cycles FOR EACH ROW EXECUTE FUNCTION protect_catalogue_evidence_parent_change();
CREATE TRIGGER catalogue_application_routes_evidence_parent_guard BEFORE UPDATE OF program_id, scholarship_cycle_id, source_family, education_source_id, scholarship_source_id ON catalogue_application_routes FOR EACH ROW EXECUTE FUNCTION protect_catalogue_evidence_parent_change();
CREATE TRIGGER university_sources_evidence_parent_guard BEFORE UPDATE OF university_id, program_id ON university_sources FOR EACH ROW EXECUTE FUNCTION protect_catalogue_evidence_parent_change();
CREATE TRIGGER scholarship_sources_evidence_parent_guard BEFORE UPDATE OF scholarship_id ON scholarship_sources FOR EACH ROW EXECUTE FUNCTION protect_catalogue_evidence_parent_change();
