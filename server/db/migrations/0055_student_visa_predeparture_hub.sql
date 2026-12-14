CREATE TABLE student_predeparture_plans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  destination_country char(2) CHECK (destination_country IS NULL OR destination_country ~ '^[A-Z]{2}$'),
  departure_date date,
  accommodation_status text NOT NULL DEFAULT 'not_recorded' CHECK (accommodation_status IN ('not_recorded','researching','booked','arranged')),
  accommodation_name text CHECK (accommodation_name IS NULL OR length(accommodation_name)<=180),
  accommodation_address text CHECK (accommodation_address IS NULL OR length(accommodation_address)<=500),
  flight_number text CHECK (flight_number IS NULL OR length(flight_number)<=40),
  arrival_airport text CHECK (arrival_airport IS NULL OR length(arrival_airport)<=120),
  arrival_at timestamptz,
  insurance_status text NOT NULL DEFAULT 'not_recorded' CHECK (insurance_status IN ('not_recorded','researching','arranged')),
  registration_status text NOT NULL DEFAULT 'not_recorded' CHECK (registration_status IN ('not_recorded','preparing','ready')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE student_predeparture_tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  task_type text NOT NULL CHECK (task_type IN ('travel','accommodation','flight','insurance','university_registration','emergency','packing','other')),
  title text NOT NULL CHECK (length(btrim(title)) BETWEEN 2 AND 180),
  notes text NOT NULL DEFAULT '' CHECK (length(notes)<=1200),
  due_date date,
  status text NOT NULL DEFAULT 'not_started' CHECK (status IN ('not_started','in_progress','completed','cancelled')),
  source_title text CHECK (source_title IS NULL OR length(source_title)<=200),
  source_url text CHECK (source_url IS NULL OR source_url ~ '^https://'),
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(id,user_id),
  CHECK ((source_title IS NULL)=(source_url IS NULL)),
  CHECK ((status='completed')=(completed_at IS NOT NULL))
);
CREATE INDEX student_predeparture_tasks_owner_due_idx ON student_predeparture_tasks(user_id,due_date,status);

CREATE TABLE student_predeparture_task_events (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id uuid NOT NULL,
  task_id uuid NOT NULL,
  event_type text NOT NULL CHECK (event_type IN ('task_created','task_updated','status_changed')),
  from_status text,
  to_status text,
  changes jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY(task_id,user_id) REFERENCES student_predeparture_tasks(id,user_id) ON DELETE CASCADE
);
CREATE INDEX student_predeparture_task_events_owner_idx ON student_predeparture_task_events(user_id,task_id,id);

CREATE TABLE student_emergency_contacts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  full_name text NOT NULL CHECK (length(btrim(full_name)) BETWEEN 2 AND 160),
  relationship text NOT NULL CHECK (length(btrim(relationship)) BETWEEN 2 AND 80),
  phone text NOT NULL CHECK (length(btrim(phone)) BETWEEN 5 AND 40),
  email text CHECK (email IS NULL OR length(email)<=254),
  country_code char(2) CHECK (country_code IS NULL OR country_code ~ '^[A-Z]{2}$'),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(id,user_id)
);
CREATE INDEX student_emergency_contacts_owner_idx ON student_emergency_contacts(user_id,created_at);

CREATE TABLE student_visa_cases (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  destination_country char(2) NOT NULL CHECK (destination_country ~ '^[A-Z]{2}$'),
  institution_name text CHECK (institution_name IS NULL OR length(institution_name)<=200),
  programme_name text CHECK (programme_name IS NULL OR length(programme_name)<=200),
  workflow_status text NOT NULL DEFAULT 'planning' CHECK (workflow_status IN ('planning','preparing_documents','appointment_booked','student_reported_submitted','student_reported_decision','closed')),
  appointment_at timestamptz,
  deadline date,
  source_title text CHECK (source_title IS NULL OR length(source_title)<=200),
  source_url text CHECK (source_url IS NULL OR source_url ~ '^https://'),
  private_notes text NOT NULL DEFAULT '' CHECK (length(private_notes)<=2000),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(id,user_id),
  CHECK ((source_title IS NULL)=(source_url IS NULL))
);
CREATE INDEX student_visa_cases_owner_idx ON student_visa_cases(user_id,deadline,updated_at DESC);

CREATE TABLE student_visa_checklist_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  visa_case_id uuid NOT NULL,
  item_type text NOT NULL CHECK (item_type IN ('identity_document','application_form','financial_evidence','insurance','appointment','other')),
  title text NOT NULL CHECK (length(btrim(title)) BETWEEN 2 AND 180),
  notes text NOT NULL DEFAULT '' CHECK (length(notes)<=1200),
  due_date date,
  status text NOT NULL DEFAULT 'not_started' CHECK (status IN ('not_started','in_progress','ready_for_review','completed','cancelled')),
  document_id uuid,
  source_title text CHECK (source_title IS NULL OR length(source_title)<=200),
  source_url text CHECK (source_url IS NULL OR source_url ~ '^https://'),
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(id,user_id),
  FOREIGN KEY(visa_case_id,user_id) REFERENCES student_visa_cases(id,user_id) ON DELETE CASCADE,
  FOREIGN KEY(document_id,user_id) REFERENCES student_documents(id,user_id) ON DELETE SET NULL (document_id),
  CHECK ((source_title IS NULL)=(source_url IS NULL)),
  CHECK ((status='completed')=(completed_at IS NOT NULL))
);
CREATE INDEX student_visa_checklist_case_idx ON student_visa_checklist_items(user_id,visa_case_id,due_date,status);

CREATE TABLE student_visa_case_events (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id uuid NOT NULL,
  visa_case_id uuid NOT NULL,
  event_type text NOT NULL CHECK (event_type IN ('case_created','status_changed','appointment_changed','deadline_changed','source_changed','note_changed','checklist_item_created','checklist_item_updated')),
  from_status text,
  to_status text,
  changes jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY(visa_case_id,user_id) REFERENCES student_visa_cases(id,user_id) ON DELETE CASCADE
);
CREATE INDEX student_visa_case_events_owner_idx ON student_visa_case_events(user_id,visa_case_id,id);

CREATE FUNCTION prevent_student_journey_event_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP='DELETE' AND pg_trigger_depth()>1 THEN RETURN OLD; END IF;
  RAISE EXCEPTION 'Student journey history is append-only' USING ERRCODE='55000';
END;
$$;
CREATE TRIGGER student_visa_case_events_append_only
  BEFORE UPDATE OR DELETE ON student_visa_case_events
  FOR EACH ROW EXECUTE FUNCTION prevent_student_journey_event_mutation();
CREATE TRIGGER student_predeparture_task_events_append_only
  BEFORE UPDATE OR DELETE ON student_predeparture_task_events
  FOR EACH ROW EXECUTE FUNCTION prevent_student_journey_event_mutation();
