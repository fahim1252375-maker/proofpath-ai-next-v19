-- Private, student-entered opportunities. These records are never catalogue records.
CREATE TABLE personal_opportunities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('university','programme','scholarship','opportunity')),
  opportunity_name text NOT NULL CHECK (char_length(btrim(opportunity_name)) BETWEEN 2 AND 240),
  institution text NOT NULL DEFAULT '' CHECK (char_length(institution) <= 240),
  country_code char(2) CHECK (country_code IS NULL OR country_code ~ '^[A-Z]{2}$'),
  degree_level text NOT NULL DEFAULT '' CHECK (char_length(degree_level) <= 100),
  programme_name text NOT NULL DEFAULT '' CHECK (char_length(programme_name) <= 240),
  tuition_amount numeric(14,2) CHECK (tuition_amount IS NULL OR tuition_amount >= 0),
  tuition_currency char(3) CHECK (tuition_currency IS NULL OR tuition_currency ~ '^[A-Z]{3}$'),
  duration text NOT NULL DEFAULT '' CHECK (char_length(duration) <= 120),
  intake text NOT NULL DEFAULT '' CHECK (char_length(intake) <= 120),
  application_deadline date,
  official_website_url text CHECK (official_website_url IS NULL OR official_website_url ~ '^https://'),
  application_url text CHECK (application_url IS NULL OR application_url ~ '^https://'),
  eligibility_info text NOT NULL DEFAULT '' CHECK (char_length(eligibility_info) <= 3000),
  funding_details text NOT NULL DEFAULT '' CHECK (char_length(funding_details) <= 3000),
  personal_notes text NOT NULL DEFAULT '' CHECK (char_length(personal_notes) <= 4000),
  priority text NOT NULL DEFAULT 'normal' CHECK (priority IN ('low','normal','high')),
  personal_status text NOT NULL DEFAULT 'saved' CHECK (personal_status IN ('saved','researching','planning','shortlisted','applied','archived')),
  record_origin text NOT NULL DEFAULT 'student_provided' CHECK (record_origin='student_provided'),
  verification_status text NOT NULL DEFAULT 'unverified' CHECK (verification_status='unverified'),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id,user_id),
  CHECK ((tuition_amount IS NULL) = (tuition_currency IS NULL))
);

CREATE INDEX personal_opportunities_owner_updated_idx
  ON personal_opportunities(user_id,updated_at DESC);
CREATE INDEX personal_opportunities_owner_kind_status_idx
  ON personal_opportunities(user_id,kind,personal_status,priority);

CREATE TABLE personal_opportunity_comparisons (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  pathway_id uuid,
  title text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 2 AND 160),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id,user_id),
  FOREIGN KEY (pathway_id,user_id)
    REFERENCES study_pathways(id,user_id) ON DELETE CASCADE
);

CREATE TABLE personal_opportunity_comparison_items (
  comparison_id uuid NOT NULL,
  user_id uuid NOT NULL,
  opportunity_id uuid NOT NULL,
  position smallint NOT NULL CHECK (position BETWEEN 1 AND 4),
  PRIMARY KEY (comparison_id,position),
  UNIQUE (comparison_id,opportunity_id),
  FOREIGN KEY (comparison_id,user_id)
    REFERENCES personal_opportunity_comparisons(id,user_id) ON DELETE CASCADE,
  FOREIGN KEY (opportunity_id,user_id)
    REFERENCES personal_opportunities(id,user_id) ON DELETE CASCADE
);

CREATE TABLE study_pathway_personal_opportunities (
  user_id uuid NOT NULL,
  pathway_id uuid NOT NULL,
  opportunity_id uuid NOT NULL,
  linked_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (pathway_id,opportunity_id),
  FOREIGN KEY (pathway_id,user_id)
    REFERENCES study_pathways(id,user_id) ON DELETE CASCADE,
  FOREIGN KEY (opportunity_id,user_id)
    REFERENCES personal_opportunities(id,user_id) ON DELETE CASCADE
);
CREATE INDEX study_pathway_personal_opportunities_owner_idx
  ON study_pathway_personal_opportunities(user_id,pathway_id,linked_at DESC);

-- Student-entered programme, scholarship, and other opportunities can be
-- associated with one or more of the same student's personal universities.
CREATE TABLE personal_opportunity_university_links (
  user_id uuid NOT NULL,
  opportunity_id uuid NOT NULL,
  university_opportunity_id uuid NOT NULL,
  linked_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (opportunity_id,university_opportunity_id),
  CHECK (opportunity_id <> university_opportunity_id),
  FOREIGN KEY (opportunity_id,user_id)
    REFERENCES personal_opportunities(id,user_id) ON DELETE CASCADE,
  FOREIGN KEY (university_opportunity_id,user_id)
    REFERENCES personal_opportunities(id,user_id) ON DELETE CASCADE
);
CREATE INDEX personal_opportunity_university_links_owner_idx
  ON personal_opportunity_university_links(user_id,opportunity_id,linked_at DESC);

CREATE TABLE application_personal_opportunities (
  user_id uuid NOT NULL,
  application_id uuid NOT NULL,
  opportunity_id uuid NOT NULL,
  relationship text NOT NULL CHECK (relationship IN ('primary','university','programme','scholarship','related')),
  linked_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (application_id,opportunity_id),
  FOREIGN KEY (application_id,user_id)
    REFERENCES applications(id,user_id) ON DELETE CASCADE,
  FOREIGN KEY (opportunity_id,user_id)
    REFERENCES personal_opportunities(id,user_id) ON DELETE CASCADE
);
CREATE INDEX application_personal_opportunities_owner_idx
  ON application_personal_opportunities(user_id,application_id,relationship);

ALTER TABLE applications
  ADD COLUMN personal_opportunity_id uuid,
  DROP CONSTRAINT applications_catalogue_target_check,
  ADD CONSTRAINT applications_catalogue_target_check
    CHECK (opportunity_id IS NOT NULL OR university_id IS NOT NULL OR pathway_id IS NOT NULL OR personal_opportunity_id IS NOT NULL),
  ADD CONSTRAINT applications_personal_opportunity_owner_fk
    FOREIGN KEY (personal_opportunity_id,user_id)
    REFERENCES personal_opportunities(id,user_id) ON DELETE RESTRICT;

CREATE INDEX applications_owner_personal_opportunity_idx
  ON applications(user_id,personal_opportunity_id) WHERE personal_opportunity_id IS NOT NULL;
CREATE UNIQUE INDEX applications_owner_personal_identity_idx
  ON applications(user_id,personal_opportunity_id)
  WHERE personal_opportunity_id IS NOT NULL AND archived_at IS NULL;
