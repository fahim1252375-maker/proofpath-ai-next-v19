CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL UNIQUE,
  password_hash text NOT NULL,
  role text NOT NULL DEFAULT 'student' CHECK (role IN ('student','admin')),
  age_band text NOT NULL DEFAULT 'unknown' CHECK (age_band IN ('under_18','18_plus','unknown')),
  email_verified_at timestamptz,
  terms_accepted_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash text NOT NULL UNIQUE, csrf_hash text NOT NULL, expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(), last_seen_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX sessions_user_idx ON sessions(user_id);
CREATE INDEX sessions_expiry_idx ON sessions(expires_at);
CREATE TABLE student_profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  display_name text NOT NULL DEFAULT '', country_code char(2), city text, education_level text,
  institution text, graduation_year integer CHECK (graduation_year BETWEEN 1950 AND 2150),
  gpa numeric(5,2), gpa_scale numeric(5,2), age_band text NOT NULL DEFAULT 'unknown' CHECK (age_band IN ('under_18','18_plus','unknown')),
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE academic_goals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title text NOT NULL, country_code char(2), degree_level text, subject text, target_start_year integer,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX academic_goals_user_idx ON academic_goals(user_id);
CREATE TABLE subjects (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL UNIQUE, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE profile_subjects (user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE, subject_id uuid NOT NULL REFERENCES subjects(id) ON DELETE CASCADE, PRIMARY KEY(user_id,subject_id));
CREATE TABLE skills (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE, name text NOT NULL, level text, created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(user_id,name));
CREATE TABLE achievements (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE, title text NOT NULL, issuer text, achieved_on date, notes text, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE onboarding_progress (user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, current_step text NOT NULL DEFAULT 'profile', completed_at timestamptz, updated_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE user_preferences (user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, timezone text NOT NULL DEFAULT 'UTC', locale text NOT NULL DEFAULT 'en', email_notifications boolean NOT NULL DEFAULT false, theme text NOT NULL DEFAULT 'system' CHECK(theme IN ('light','dark','system')), created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now());

CREATE TABLE organizations (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL UNIQUE, website_url text, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE opportunities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), organization_id uuid REFERENCES organizations(id) ON DELETE SET NULL,
  title text NOT NULL, summary text NOT NULL DEFAULT '', category text NOT NULL, country_code char(2),
  degree_level text, subject text, funding_summary text, deadline date, application_url text,
  status text NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','in_review','published','rejected','expired')),
  verification_status text NOT NULL DEFAULT 'unverified' CHECK(verification_status IN ('unverified','reviewed','verified')),
  published_at timestamptz, expires_at timestamptz, created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX opportunities_search_idx ON opportunities(status,category,country_code,deadline);
CREATE TABLE opportunity_requirements (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), opportunity_id uuid NOT NULL REFERENCES opportunities(id) ON DELETE CASCADE, label text NOT NULL, description text NOT NULL DEFAULT '', created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE opportunity_sources (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), opportunity_id uuid NOT NULL REFERENCES opportunities(id) ON DELETE CASCADE, url text NOT NULL, title text NOT NULL DEFAULT '', source_type text NOT NULL DEFAULT 'official', checked_at timestamptz, reviewer_notes text, created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX opportunity_sources_opportunity_idx ON opportunity_sources(opportunity_id);
CREATE TABLE opportunity_reviews (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), opportunity_id uuid NOT NULL REFERENCES opportunities(id) ON DELETE CASCADE, reviewer_id uuid REFERENCES users(id) ON DELETE SET NULL, decision text NOT NULL CHECK(decision IN ('approved','rejected','needs_changes')), notes text NOT NULL DEFAULT '', created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX opportunity_reviews_opportunity_idx ON opportunity_reviews(opportunity_id,created_at DESC);
CREATE TABLE saved_opportunities (user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE, opportunity_id uuid NOT NULL REFERENCES opportunities(id) ON DELETE CASCADE, created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(user_id,opportunity_id));
CREATE TABLE eligibility_results (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE, opportunity_id uuid NOT NULL REFERENCES opportunities(id) ON DELETE CASCADE, result text NOT NULL CHECK(result IN ('meets','does_not_meet','unknown')), explanation jsonb NOT NULL DEFAULT '[]', evaluated_at timestamptz NOT NULL DEFAULT now(), UNIQUE(user_id,opportunity_id));
CREATE INDEX eligibility_user_idx ON eligibility_results(user_id,evaluated_at DESC);

CREATE TABLE applications (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE, opportunity_id uuid NOT NULL REFERENCES opportunities(id) ON DELETE RESTRICT, status text NOT NULL DEFAULT 'researching' CHECK(status IN ('researching','preparing','submitted','withdrawn','decided')), notes text NOT NULL DEFAULT '', created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(), UNIQUE(user_id,opportunity_id));
CREATE TABLE application_tasks (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE, application_id uuid REFERENCES applications(id) ON DELETE CASCADE, title text NOT NULL, due_at timestamptz, completed_at timestamptz, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX tasks_user_due_idx ON application_tasks(user_id,due_at);
CREATE TABLE notifications (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE, title text NOT NULL, body text NOT NULL, read_at timestamptz, created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX notifications_user_idx ON notifications(user_id,created_at DESC);
CREATE TABLE conversations (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE, title text NOT NULL DEFAULT 'New conversation', created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE messages (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), conversation_id uuid NOT NULL REFERENCES conversations(id) ON DELETE CASCADE, user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE, role text NOT NULL CHECK(role IN ('user','assistant')), content text NOT NULL, citations jsonb NOT NULL DEFAULT '[]', created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX messages_conversation_idx ON messages(conversation_id,created_at);
CREATE TABLE audit_events (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), actor_id uuid REFERENCES users(id) ON DELETE SET NULL, action text NOT NULL, target_type text NOT NULL, target_id uuid, metadata jsonb NOT NULL DEFAULT '{}', created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX audit_events_created_idx ON audit_events(created_at DESC);
