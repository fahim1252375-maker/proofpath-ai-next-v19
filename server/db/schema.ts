import { sql } from 'drizzle-orm';
import { pgTable, uuid, text, timestamp, boolean, date, integer, bigint, jsonb, numeric, char, primaryKey, index, unique, uniqueIndex, check, foreignKey } from 'drizzle-orm/pg-core';

export const users = pgTable('users', { id: uuid().defaultRandom().primaryKey(), email: text().notNull().unique(), passwordHash: text('password_hash').notNull(), role: text().notNull().default('student'), ageBand: text('age_band').notNull().default('unknown'), emailVerifiedAt: timestamp('email_verified_at',{withTimezone:true}), termsAcceptedAt: timestamp('terms_accepted_at',{withTimezone:true}).notNull(), createdAt: timestamp('created_at',{withTimezone:true}).notNull().defaultNow(), updatedAt: timestamp('updated_at',{withTimezone:true}).notNull().defaultNow() });
export const sessions = pgTable('sessions', { id: uuid().defaultRandom().primaryKey(), userId: uuid('user_id').notNull().references(()=>users.id,{onDelete:'cascade'}), tokenHash: text('token_hash').notNull().unique(), csrfHash: text('csrf_hash').notNull(), expiresAt: timestamp('expires_at',{withTimezone:true}).notNull(), createdAt: timestamp('created_at',{withTimezone:true}).notNull().defaultNow(), lastSeenAt: timestamp('last_seen_at',{withTimezone:true}).notNull().defaultNow() }, t=>[index('sessions_user_idx').on(t.userId),index('sessions_expiry_idx').on(t.expiresAt)]);
export const profiles = pgTable('student_profiles', { id: uuid().defaultRandom().primaryKey(), userId: uuid('user_id').notNull().references(()=>users.id,{onDelete:'cascade'}).unique(), displayName: text('display_name').notNull().default(''), countryCode: char('country_code',{length:2}), nationalityCode: char('nationality_code',{length:2}), city: text(), educationLevel: text('education_level'), institution: text(), graduationYear: integer('graduation_year'), gpa: numeric({precision:5,scale:2}), gpaScale: numeric('gpa_scale',{precision:5,scale:2}), ageBand: text('age_band').notNull().default('unknown'), createdAt: timestamp('created_at',{withTimezone:true}).notNull().defaultNow(), updatedAt: timestamp('updated_at',{withTimezone:true}).notNull().defaultNow() });
export const organizations = pgTable('organizations', { id: uuid().defaultRandom().primaryKey(), name: text().notNull().unique(), websiteUrl: text('website_url'), createdAt: timestamp('created_at',{withTimezone:true}).notNull().defaultNow() });
export const opportunities = pgTable('opportunities', { id: uuid().defaultRandom().primaryKey(), organizationId: uuid('organization_id').references(()=>organizations.id,{onDelete:'set null'}), title: text().notNull(), summary: text().notNull().default(''), category: text().notNull(), countryCode: char('country_code',{length:2}), degreeLevel: text('degree_level'), subject: text(), fundingSummary: text('funding_summary'), deadline: date(), applicationUrl: text('application_url'), status: text().notNull().default('draft'), verificationStatus: text('verification_status').notNull().default('unverified'), publishedAt: timestamp('published_at',{withTimezone:true}), expiresAt: timestamp('expires_at',{withTimezone:true}), createdBy: uuid('created_by').references(()=>users.id,{onDelete:'set null'}), createdAt: timestamp('created_at',{withTimezone:true}).notNull().defaultNow(), updatedAt: timestamp('updated_at',{withTimezone:true}).notNull().defaultNow() }, t=>[index('opportunities_search_idx').on(t.status,t.category,t.countryCode,t.deadline)]);
export const savedOpportunities = pgTable('saved_opportunities', { userId: uuid('user_id').notNull().references(()=>users.id,{onDelete:'cascade'}), opportunityId: uuid('opportunity_id').notNull().references(()=>opportunities.id,{onDelete:'cascade'}), createdAt: timestamp('created_at',{withTimezone:true}).notNull().defaultNow() }, t=>[primaryKey({columns:[t.userId,t.opportunityId]})]);
export const applications = pgTable('applications', { id: uuid().defaultRandom().primaryKey(), userId: uuid('user_id').notNull().references(()=>users.id,{onDelete:'cascade'}), opportunityId: uuid('opportunity_id').notNull().references(()=>opportunities.id,{onDelete:'restrict'}), status: text().notNull().default('researching'), notes: text().notNull().default(''), depositStatus: text('deposit_status').notNull().default('not_recorded'), depositDueDate: date('deposit_due_date'), depositPaidAt: date('deposit_paid_at'), depositNotes: text('deposit_notes').notNull().default(''), depositEvidenceTitle: text('deposit_evidence_title'), depositEvidenceUrl: text('deposit_evidence_url'), createdAt: timestamp('created_at',{withTimezone:true}).notNull().defaultNow(), updatedAt: timestamp('updated_at',{withTimezone:true}).notNull().defaultNow() }, t=>[unique('applications_user_opportunity_unique').on(t.userId,t.opportunityId),index('applications_deposit_due_idx').on(t.userId,t.depositDueDate).where(sql`${t.depositStatus}='pending' AND ${t.depositDueDate} IS NOT NULL`)]);
export const readinessAssessments = pgTable('readiness_assessments', { id: uuid().defaultRandom().primaryKey(), userId: uuid('user_id').notNull().references(()=>users.id,{onDelete:'cascade'}), applicationId: uuid('application_id').references(()=>applications.id,{onDelete:'cascade'}), status: text().notNull(), completed: jsonb().notNull().default([]), missing: jsonb().notNull().default([]), unverified: jsonb().notNull().default([]), conflicts: jsonb().notNull().default([]), nextSteps: jsonb('next_steps').notNull().default([]), requestKey: text('request_key'), createdAt: timestamp('created_at',{withTimezone:true}).notNull().defaultNow() }, t=>[index('readiness_assessments_owner_idx').on(t.userId,t.createdAt), index('readiness_assessments_request_idx').on(t.userId,t.requestKey)]);
export const tasks = pgTable('application_tasks', { id: uuid().defaultRandom().primaryKey(), userId: uuid('user_id').notNull().references(()=>users.id,{onDelete:'cascade'}), applicationId: uuid('application_id').references(()=>applications.id,{onDelete:'cascade'}), title: text().notNull(), dueAt: timestamp('due_at',{withTimezone:true}), completedAt: timestamp('completed_at',{withTimezone:true}), createdAt: timestamp('created_at',{withTimezone:true}).notNull().defaultNow(), updatedAt: timestamp('updated_at',{withTimezone:true}).notNull().defaultNow() }, t=>[index('tasks_user_due_idx').on(t.userId,t.dueAt)]);
export const conversations = pgTable('conversations', { id: uuid().defaultRandom().primaryKey(), userId: uuid('user_id').notNull().references(()=>users.id,{onDelete:'cascade'}), title: text().notNull().default('New conversation'), createdAt: timestamp('created_at',{withTimezone:true}).notNull().defaultNow(), updatedAt: timestamp('updated_at',{withTimezone:true}).notNull().defaultNow() });
export const messages = pgTable('messages', { id: uuid().defaultRandom().primaryKey(), conversationId: uuid('conversation_id').notNull().references(()=>conversations.id,{onDelete:'cascade'}), userId: uuid('user_id').notNull().references(()=>users.id,{onDelete:'cascade'}), role: text().notNull(), content: text().notNull(), citations: jsonb().notNull().default([]), createdAt: timestamp('created_at',{withTimezone:true}).notNull().defaultNow() }, t=>[index('messages_conversation_idx').on(t.conversationId,t.createdAt)]);
export const aiUsageEvents = pgTable('ai_usage_events', { id: uuid().defaultRandom().primaryKey(), userId: uuid('user_id').notNull().references(()=>users.id,{onDelete:'cascade'}), conversationId: uuid('conversation_id').references(()=>conversations.id,{onDelete:'set null'}), provider: text().notNull(), model: text().notNull(), inputTokens: integer('input_tokens'), outputTokens: integer('output_tokens'), totalTokens: integer('total_tokens'), neuronsUsed: numeric('neurons_used',{precision:16,scale:6}), estimatedCostUsd: numeric('estimated_cost_usd',{precision:12,scale:8}), status: text().notNull(), errorCode: text('error_code'), createdAt: timestamp('created_at',{withTimezone:true}).notNull().defaultNow() }, t=>[index('ai_usage_events_created_idx').on(t.createdAt),index('ai_usage_events_user_idx').on(t.userId,t.createdAt)]);
export const aiDailyNeuronUsage = pgTable('ai_daily_neuron_usage', { quotaDate: date('quota_date').primaryKey(), reservedNeurons: numeric('reserved_neurons',{precision:16,scale:6}).notNull().default('0'), usedNeurons: numeric('used_neurons',{precision:16,scale:6}).notNull().default('0'), updatedAt: timestamp('updated_at',{withTimezone:true}).notNull().defaultNow() });
export const auditEvents = pgTable('audit_events', { id: uuid().defaultRandom().primaryKey(), actorId: uuid('actor_id').references(()=>users.id,{onDelete:'set null'}), action: text().notNull(), targetType: text('target_type').notNull(), targetId: uuid('target_id'), metadata: jsonb().notNull().default({}), createdAt: timestamp('created_at',{withTimezone:true}).notNull().defaultNow() }, t=>[index('audit_events_created_idx').on(t.createdAt)]);
export const academicGoals = pgTable('academic_goals', { id: uuid().defaultRandom().primaryKey(), userId: uuid('user_id').notNull().references(()=>users.id,{onDelete:'cascade'}), title: text().notNull(), countryCode: char('country_code',{length:2}), degreeLevel: text('degree_level'), subject: text(), targetStartYear: integer('target_start_year'), createdAt: timestamp('created_at',{withTimezone:true}).notNull().defaultNow() }, t=>[index('academic_goals_user_idx').on(t.userId)]);
export const subjects = pgTable('subjects',{id:uuid().defaultRandom().primaryKey(),name:text().notNull().unique(),createdAt:timestamp('created_at',{withTimezone:true}).notNull().defaultNow()});
export const profileSubjects = pgTable('profile_subjects',{userId:uuid('user_id').notNull().references(()=>users.id,{onDelete:'cascade'}),subjectId:uuid('subject_id').notNull().references(()=>subjects.id,{onDelete:'cascade'})},t=>[primaryKey({columns:[t.userId,t.subjectId]})]);
export const skills = pgTable('skills',{id:uuid().defaultRandom().primaryKey(),userId:uuid('user_id').notNull().references(()=>users.id,{onDelete:'cascade'}),name:text().notNull(),level:text(),createdAt:timestamp('created_at',{withTimezone:true}).notNull().defaultNow()},t=>[unique('skills_user_name_unique').on(t.userId,t.name)]);
export const achievements = pgTable('achievements',{id:uuid().defaultRandom().primaryKey(),userId:uuid('user_id').notNull().references(()=>users.id,{onDelete:'cascade'}),title:text().notNull(),issuer:text(),achievedOn:date('achieved_on'),notes:text(),createdAt:timestamp('created_at',{withTimezone:true}).notNull().defaultNow()});
export const onboardingProgress = pgTable('onboarding_progress',{userId:uuid('user_id').notNull().primaryKey().references(()=>users.id,{onDelete:'cascade'}),currentStep:text('current_step').notNull().default('profile'),completedAt:timestamp('completed_at',{withTimezone:true}),updatedAt:timestamp('updated_at',{withTimezone:true}).notNull().defaultNow()});
export const userPreferences = pgTable('user_preferences',{userId:uuid('user_id').notNull().primaryKey().references(()=>users.id,{onDelete:'cascade'}),timezone:text().notNull().default('UTC'),locale:text().notNull().default('en'),emailNotifications:boolean('email_notifications').notNull().default(false),theme:text().notNull().default('system'),reminderDays:integer('reminder_days').array().notNull().default([30,14,7,3,1]),createdAt:timestamp('created_at',{withTimezone:true}).notNull().defaultNow(),updatedAt:timestamp('updated_at',{withTimezone:true}).notNull().defaultNow()});
export const opportunityRequirements=pgTable('opportunity_requirements',{id:uuid().defaultRandom().primaryKey(),opportunityId:uuid('opportunity_id').notNull().references(()=>opportunities.id,{onDelete:'cascade'}),label:text().notNull(),description:text().notNull().default(''),createdAt:timestamp('created_at',{withTimezone:true}).notNull().defaultNow()});
export const opportunitySources=pgTable('opportunity_sources',{id:uuid().defaultRandom().primaryKey(),opportunityId:uuid('opportunity_id').notNull().references(()=>opportunities.id,{onDelete:'cascade'}),url:text().notNull(),title:text().notNull().default(''),sourceType:text('source_type').notNull().default('official'),checkedAt:timestamp('checked_at',{withTimezone:true}),reviewerNotes:text('reviewer_notes'),createdAt:timestamp('created_at',{withTimezone:true}).notNull().defaultNow()},t=>[index('opportunity_sources_opportunity_idx').on(t.opportunityId)]);
export const opportunityReviews=pgTable('opportunity_reviews',{id:uuid().defaultRandom().primaryKey(),opportunityId:uuid('opportunity_id').notNull().references(()=>opportunities.id,{onDelete:'cascade'}),reviewerId:uuid('reviewer_id').references(()=>users.id,{onDelete:'set null'}),decision:text().notNull(),notes:text().notNull().default(''),createdAt:timestamp('created_at',{withTimezone:true}).notNull().defaultNow()},t=>[index('opportunity_reviews_opportunity_idx').on(t.opportunityId,t.createdAt)]);
export const eligibilityResults=pgTable('eligibility_results',{id:uuid().defaultRandom().primaryKey(),userId:uuid('user_id').notNull().references(()=>users.id,{onDelete:'cascade'}),opportunityId:uuid('opportunity_id').notNull().references(()=>opportunities.id,{onDelete:'cascade'}),result:text().notNull(),explanation:jsonb().notNull().default([]),evaluatedAt:timestamp('evaluated_at',{withTimezone:true}).notNull().defaultNow()},t=>[unique('eligibility_results_user_opportunity_unique').on(t.userId,t.opportunityId),index('eligibility_user_idx').on(t.userId,t.evaluatedAt)]);
export const notifications=pgTable('notifications',{id:uuid().defaultRandom().primaryKey(),userId:uuid('user_id').notNull().references(()=>users.id,{onDelete:'cascade'}),title:text().notNull(),body:text().notNull(),notificationKey:text('notification_key'),readAt:timestamp('read_at',{withTimezone:true}),createdAt:timestamp('created_at',{withTimezone:true}).notNull().defaultNow()},t=>[unique('notifications_id_user_id_unique').on(t.id,t.userId),index('notifications_user_idx').on(t.userId,t.createdAt),uniqueIndex('notifications_user_notification_key_unique').on(t.userId,t.notificationKey).where(sql`notification_key IS NOT NULL`)]);
export const notificationEmailOutbox=pgTable('notification_email_outbox',{id:uuid().defaultRandom().primaryKey(),notificationId:uuid('notification_id').notNull(),userId:uuid('user_id').notNull().references(()=>users.id,{onDelete:'cascade'}),status:text().notNull().default('pending'),provider:text(),providerMessageId:text('provider_message_id'),idempotencyKey:text('idempotency_key').notNull().unique(),attemptCount:integer('attempt_count').notNull().default(0),nextRetryAt:timestamp('next_retry_at',{withTimezone:true}),lastErrorCode:text('last_error_code'),leaseStartedAt:timestamp('lease_started_at',{withTimezone:true}),createdAt:timestamp('created_at',{withTimezone:true}).notNull().defaultNow(),updatedAt:timestamp('updated_at',{withTimezone:true}).notNull().defaultNow()},t=>[foreignKey({columns:[t.notificationId,t.userId],foreignColumns:[notifications.id,notifications.userId]}).onDelete('cascade'),unique('notification_email_outbox_notification_id_key').on(t.notificationId),index('notification_email_outbox_queue_idx').on(t.nextRetryAt,t.createdAt).where(sql`${t.status} IN ('pending','failed')`),index('notification_email_outbox_lease_idx').on(t.leaseStartedAt).where(sql`${t.status}='sending'`),check('notification_email_outbox_attempt_count_check',sql`${t.attemptCount} BETWEEN 0 AND 8`),check('notification_email_outbox_lease_state_check',sql`(${t.status}='sending')=(${t.leaseStartedAt} IS NOT NULL)`),check('notification_email_outbox_failed_state_check',sql`${t.status}<>'failed' OR ${t.lastErrorCode} IS NOT NULL`)]);
export const notificationGenerationState=pgTable('notification_generation_state',{userId:uuid('user_id').notNull().primaryKey().references(()=>users.id,{onDelete:'cascade'}),attemptCount:integer('attempt_count').notNull().default(0),lastAttemptAt:timestamp('last_attempt_at',{withTimezone:true}),lastSuccessAt:timestamp('last_success_at',{withTimezone:true}),nextRetryAt:timestamp('next_retry_at',{withTimezone:true}),lastErrorCode:text('last_error_code'),updatedAt:timestamp('updated_at',{withTimezone:true}).notNull().defaultNow()},t=>[check('notification_generation_state_attempt_count_check',sql`${t.attemptCount}>=0`),check('notification_generation_state_error_state_check',sql`(${t.attemptCount}=0 AND ${t.lastErrorCode} IS NULL AND ${t.nextRetryAt} IS NULL) OR ${t.attemptCount}>0`),index('notification_generation_state_retry_idx').on(t.nextRetryAt).where(sql`${t.nextRetryAt} IS NOT NULL`)]);
export const comparisonItems=pgTable('comparison_items',{userId:uuid('user_id').notNull().references(()=>users.id,{onDelete:'cascade'}),opportunityId:uuid('opportunity_id').notNull().references(()=>opportunities.id,{onDelete:'cascade'}),createdAt:timestamp('created_at',{withTimezone:true}).notNull().defaultNow()},t=>[primaryKey({columns:[t.userId,t.opportunityId]}),index('comparison_items_user_idx').on(t.userId,t.createdAt)]);
export const contactMessages=pgTable('contact_messages',{id:uuid().defaultRandom().primaryKey(),userId:uuid('user_id').references(()=>users.id,{onDelete:'set null'}),name:text().notNull(),email:text().notNull(),category:text().notNull(),subject:text().notNull(),message:text().notNull(),status:text().notNull().default('new'),privacyAcknowledgedAt:timestamp('privacy_acknowledged_at',{withTimezone:true}).notNull(),reviewedBy:uuid('reviewed_by').references(()=>users.id,{onDelete:'set null'}),reviewedAt:timestamp('reviewed_at',{withTimezone:true}),createdAt:timestamp('created_at',{withTimezone:true}).notNull().defaultNow()},t=>[index('contact_messages_status_created_idx').on(t.status,t.createdAt),index('contact_messages_email_idx').on(t.email,t.createdAt)]);
export const universities=pgTable('universities',{id:uuid().defaultRandom().primaryKey(),officialName:text('official_name').notNull(),countryCode:char('country_code',{length:2}).notNull(),city:text(),region:text(),institutionType:text('institution_type'),websiteUrl:text('website_url'),description:text().notNull().default(''),status:text().notNull().default('in_review'),lifecycleState:text('lifecycle_state').notNull().default('CANDIDATE'),verificationStatus:text('verification_status').notNull().default('unverified'),createdBy:uuid('created_by').references(()=>users.id,{onDelete:'set null'}),publishedAt:timestamp('published_at',{withTimezone:true}),createdAt:timestamp('created_at',{withTimezone:true}).notNull().defaultNow(),updatedAt:timestamp('updated_at',{withTimezone:true}).notNull().defaultNow()},t=>[index('universities_catalog_idx').on(t.status,t.countryCode,t.officialName),index('universities_lifecycle_state_idx').on(t.lifecycleState,t.updatedAt)]);
export const academicPrograms=pgTable('academic_programs',{id:uuid().defaultRandom().primaryKey(),universityId:uuid('university_id').notNull().references(()=>universities.id,{onDelete:'cascade'}),officialTitle:text('official_title').notNull(),degreeLevel:text('degree_level').notNull(),subject:text().notNull(),durationMonths:integer('duration_months'),tuitionAmount:numeric('tuition_amount',{precision:12,scale:2}),tuitionCurrency:char('tuition_currency',{length:3}),tuitionPeriod:text('tuition_period'),applicationUrl:text('application_url'),entryYear:integer('entry_year'),teachingLanguage:text('teaching_language'),studyMode:text('study_mode'),campus:text(),status:text().notNull().default('in_review'),lifecycleState:text('lifecycle_state').notNull().default('CANDIDATE'),verificationStatus:text('verification_status').notNull().default('unverified'),createdBy:uuid('created_by').references(()=>users.id,{onDelete:'set null'}),publishedAt:timestamp('published_at',{withTimezone:true}),createdAt:timestamp('created_at',{withTimezone:true}).notNull().defaultNow(),updatedAt:timestamp('updated_at',{withTimezone:true}).notNull().defaultNow()},t=>[index('academic_programs_catalog_idx').on(t.status,t.degreeLevel,t.subject),index('academic_programs_university_idx').on(t.universityId,t.status),index('academic_programs_lifecycle_state_idx').on(t.lifecycleState,t.updatedAt)]);
export const universitySources=pgTable('university_sources',{id:uuid().defaultRandom().primaryKey(),universityId:uuid('university_id').references(()=>universities.id,{onDelete:'cascade'}),programId:uuid('program_id').references(()=>academicPrograms.id,{onDelete:'cascade'}),url:text().notNull(),title:text().notNull(),officialOrganization:text('official_organization'),sourceType:text('source_type').notNull(),freshnessStatus:text('freshness_status').notNull().default('unverified'),checkedAt:timestamp('checked_at',{withTimezone:true}),nextReviewAt:timestamp('next_review_at',{withTimezone:true}),reviewNotes:text('review_notes'),createdAt:timestamp('created_at',{withTimezone:true}).notNull().defaultNow()},t=>[index('university_sources_university_idx').on(t.universityId),index('university_sources_program_idx').on(t.programId),index('university_sources_review_idx').on(t.nextReviewAt,t.freshnessStatus)]);
export const admissionRequirements=pgTable('admission_requirements',{id:uuid().defaultRandom().primaryKey(),universityId:uuid('university_id').references(()=>universities.id,{onDelete:'cascade'}),programId:uuid('program_id').references(()=>academicPrograms.id,{onDelete:'cascade'}),sourceId:uuid('source_id').notNull().references(()=>universitySources.id,{onDelete:'restrict'}),requirementType:text('requirement_type').notNull(),label:text().notNull(),valueText:text('value_text'),valueNumber:numeric('value_number',{precision:12,scale:4}),unit:text(),entryYear:integer('entry_year'),verificationStatus:text('verification_status').notNull().default('unverified'),createdAt:timestamp('created_at',{withTimezone:true}).notNull().defaultNow()},t=>[index('admission_requirements_university_idx').on(t.universityId,t.entryYear),index('admission_requirements_program_idx').on(t.programId,t.entryYear)]);
export const educationFieldEvidence=pgTable('education_field_evidence',{id:uuid().defaultRandom().primaryKey(),universityId:uuid('university_id').references(()=>universities.id,{onDelete:'cascade'}),programId:uuid('program_id').references(()=>academicPrograms.id,{onDelete:'cascade'}),fieldName:text('field_name').notNull(),fieldValue:text('field_value').notNull(),sourceId:uuid('source_id').notNull().references(()=>universitySources.id,{onDelete:'restrict'}),entryYear:integer('entry_year'),verificationStatus:text('verification_status').notNull().default('unverified'),checkedAt:timestamp('checked_at',{withTimezone:true}),createdAt:timestamp('created_at',{withTimezone:true}).notNull().defaultNow()},t=>[index('education_field_evidence_university_idx').on(t.universityId,t.fieldName),index('education_field_evidence_program_idx').on(t.programId,t.fieldName)]);
export const scholarships=pgTable('scholarships',{id:uuid().defaultRandom().primaryKey(),title:text().notNull(),organization:text().notNull(),countryCode:char('country_code',{length:2}),degreeLevel:text('degree_level').notNull(),subject:text(),summary:text().notNull().default(''),fundingCoverage:text('funding_coverage'),awardAmount:numeric('award_amount',{precision:12,scale:2}),awardCurrency:char('award_currency',{length:3}),durationMonths:integer('duration_months'),deadline:date(),applicationUrl:text('application_url'),entryYear:integer('entry_year'),status:text().notNull().default('in_review'),lifecycleState:text('lifecycle_state').notNull().default('CANDIDATE'),verificationStatus:text('verification_status').notNull().default('unverified'),createdBy:uuid('created_by').references(()=>users.id,{onDelete:'set null'}),publishedAt:timestamp('published_at',{withTimezone:true}),createdAt:timestamp('created_at',{withTimezone:true}).notNull().defaultNow(),updatedAt:timestamp('updated_at',{withTimezone:true}).notNull().defaultNow()},t=>[index('scholarships_catalog_idx').on(t.status,t.countryCode,t.degreeLevel,t.deadline),index('scholarships_subject_idx').on(t.status,t.subject,t.title),index('scholarships_lifecycle_state_idx').on(t.lifecycleState,t.updatedAt)]);
export const scholarshipSources=pgTable('scholarship_sources',{id:uuid().defaultRandom().primaryKey(),scholarshipId:uuid('scholarship_id').notNull().references(()=>scholarships.id,{onDelete:'cascade'}),url:text().notNull(),title:text().notNull(),officialOrganization:text('official_organization'),sourceType:text('source_type').notNull(),freshnessStatus:text('freshness_status').notNull().default('unverified'),checkedAt:timestamp('checked_at',{withTimezone:true}),nextReviewAt:timestamp('next_review_at',{withTimezone:true}),reviewNotes:text('review_notes'),createdAt:timestamp('created_at',{withTimezone:true}).notNull().defaultNow()},t=>[index('scholarship_sources_scholarship_idx').on(t.scholarshipId),index('scholarship_sources_review_idx').on(t.nextReviewAt,t.freshnessStatus)]);
export const scholarshipRequirements=pgTable('scholarship_requirements',{id:uuid().defaultRandom().primaryKey(),scholarshipId:uuid('scholarship_id').notNull().references(()=>scholarships.id,{onDelete:'cascade'}),sourceId:uuid('source_id').notNull().references(()=>scholarshipSources.id,{onDelete:'restrict'}),requirementType:text('requirement_type').notNull(),label:text().notNull(),valueText:text('value_text'),valueNumber:numeric('value_number',{precision:12,scale:4}),unit:text(),entryYear:integer('entry_year'),verificationStatus:text('verification_status').notNull().default('unverified'),createdAt:timestamp('created_at',{withTimezone:true}).notNull().defaultNow()},t=>[index('scholarship_requirements_scholarship_idx').on(t.scholarshipId,t.entryYear)]);
export const scholarshipFieldEvidence=pgTable('scholarship_field_evidence',{id:uuid().defaultRandom().primaryKey(),scholarshipId:uuid('scholarship_id').notNull().references(()=>scholarships.id,{onDelete:'cascade'}),sourceId:uuid('source_id').notNull().references(()=>scholarshipSources.id,{onDelete:'restrict'}),fieldName:text('field_name').notNull(),fieldValue:text('field_value').notNull(),entryYear:integer('entry_year'),verificationStatus:text('verification_status').notNull().default('unverified'),checkedAt:timestamp('checked_at',{withTimezone:true}),createdAt:timestamp('created_at',{withTimezone:true}).notNull().defaultNow()},t=>[index('scholarship_field_evidence_idx').on(t.scholarshipId,t.fieldName)]);
export const applicationPortals=pgTable('application_portals',{id:uuid().defaultRandom().primaryKey(),universityId:uuid('university_id').references(()=>universities.id,{onDelete:'cascade'}),programId:uuid('program_id').references(()=>academicPrograms.id,{onDelete:'cascade'}),sourceId:uuid('source_id').notNull().references(()=>universitySources.id,{onDelete:'restrict'}),label:text().notNull().default('Official application portal'),url:text().notNull(),entryYear:integer('entry_year'),status:text().notNull().default('in_review'),verificationStatus:text('verification_status').notNull().default('unverified'),checkedAt:timestamp('checked_at',{withTimezone:true}),createdAt:timestamp('created_at',{withTimezone:true}).notNull().defaultNow()},t=>[index('application_portals_university_idx').on(t.universityId,t.status,t.entryYear),index('application_portals_program_idx').on(t.programId,t.status,t.entryYear)]);
export const testPlans=pgTable('test_plans',{id:uuid().defaultRandom().primaryKey(),userId:uuid('user_id').notNull().references(()=>users.id,{onDelete:'cascade'}),testName:text('test_name').notNull(),plannedDate:date('planned_date'),targetScore:text('target_score'),actualScore:text('actual_score'),status:text().notNull().default('planning'),notes:text().notNull().default(''),createdAt:timestamp('created_at',{withTimezone:true}).notNull().defaultNow(),updatedAt:timestamp('updated_at',{withTimezone:true}).notNull().defaultNow()},t=>[index('test_plans_user_date_idx').on(t.userId,t.plannedDate)]);
export const testStudySessions=pgTable('test_study_sessions',{id:uuid().defaultRandom().primaryKey(),testPlanId:uuid('test_plan_id').notNull().references(()=>testPlans.id,{onDelete:'cascade'}),title:text().notNull(),scheduledDate:date('scheduled_date'),durationMinutes:integer('duration_minutes'),completedAt:timestamp('completed_at',{withTimezone:true}),createdAt:timestamp('created_at',{withTimezone:true}).notNull().defaultNow()},t=>[index('test_study_sessions_plan_idx').on(t.testPlanId,t.scheduledDate)]);
export const studyBudgets=pgTable('study_budgets',{id:uuid().defaultRandom().primaryKey(),userId:uuid('user_id').notNull().references(()=>users.id,{onDelete:'cascade'}),title:text().notNull(),targetCountry:char('target_country',{length:2}),entryYear:integer('entry_year'),currency:char({length:3}).notNull(),createdAt:timestamp('created_at',{withTimezone:true}).notNull().defaultNow(),updatedAt:timestamp('updated_at',{withTimezone:true}).notNull().defaultNow()},t=>[index('study_budgets_user_idx').on(t.userId,t.createdAt)]);
export const studyBudgetItems=pgTable('study_budget_items',{id:uuid().defaultRandom().primaryKey(),budgetId:uuid('budget_id').notNull().references(()=>studyBudgets.id,{onDelete:'cascade'}),category:text().notNull(),label:text().notNull(),amount:numeric({precision:12,scale:2}).notNull(),currency:char({length:3}).notNull(),period:text().notNull(),isEstimate:boolean('is_estimate').notNull().default(true),sourceUrl:text('source_url'),sourceNotes:text('source_notes').notNull().default(''),createdAt:timestamp('created_at',{withTimezone:true}).notNull().defaultNow()},t=>[index('study_budget_items_budget_idx').on(t.budgetId,t.category,t.createdAt)]);
export const researchItems=pgTable('research_items',{id:uuid().defaultRandom().primaryKey(),userId:uuid('user_id').notNull().references(()=>users.id,{onDelete:'cascade'}),title:text().notNull(),url:text().notNull(),normalizedUrl:text('normalized_url').generatedAlwaysAs(sql`normalize_research_url(url)`),organization:text(),sourceType:text('source_type').notNull().default('other'),status:text().notNull().default('to_read'),notes:text().notNull().default(''),tags:jsonb().notNull().default([]),addedAt:timestamp('added_at',{withTimezone:true}).notNull().defaultNow(),updatedAt:timestamp('updated_at',{withTimezone:true}).notNull().defaultNow()},t=>[index('research_items_user_status_idx').on(t.userId,t.status,t.addedAt),unique('research_items_user_normalized_url_key').on(t.userId,t.normalizedUrl)]);
export const savedSearches=pgTable('saved_searches',{id:uuid().defaultRandom().primaryKey(),userId:uuid('user_id').notNull().references(()=>users.id,{onDelete:'cascade'}),name:text().notNull(),queryText:text('query_text').notNull().default(''),category:text().notNull().default(''),countryCode:char('country_code',{length:2}),degreeLevel:text('degree_level').notNull().default(''),subject:text().notNull().default(''),searchType:text('search_type').notNull().default('opportunities'),sortOrder:text('sort_order').notNull().default('deadline'),searchConfig:jsonb('search_config').notNull().default({}),createdAt:timestamp('created_at',{withTimezone:true}).notNull().defaultNow()},t=>[unique('saved_searches_user_name_unique').on(t.userId,t.name),index('saved_searches_user_idx').on(t.userId,t.createdAt),index('saved_searches_user_type_idx').on(t.userId,t.searchType,t.createdAt)]);
export const pathfinderPreferences=pgTable('pathfinder_preferences',{userId:uuid('user_id').notNull().primaryKey().references(()=>users.id,{onDelete:'cascade'}),degreeLevel:text('degree_level'),subject:text(),preferredCountries:jsonb('preferred_countries').notNull().default([]),entryYear:integer('entry_year'),annualBudget:numeric('annual_budget',{precision:12,scale:2}),budgetCurrency:char('budget_currency',{length:3}),fundingNeeded:boolean('funding_needed').notNull().default(false),englishTest:text('english_test'),englishScore:text('english_score'),studyMode:text('study_mode').notNull().default('any'),currentStep:text('current_step').notNull().default('academic'),updatedAt:timestamp('updated_at',{withTimezone:true}).notNull().defaultNow()});
export const pathfinderRecommendations=pgTable('pathfinder_recommendations',{userId:uuid('user_id').notNull().references(()=>users.id,{onDelete:'cascade'}),programId:uuid('program_id').notNull().references(()=>academicPrograms.id,{onDelete:'cascade'}),createdAt:timestamp('created_at',{withTimezone:true}).notNull().defaultNow()},t=>[primaryKey({columns:[t.userId,t.programId]}),index('pathfinder_recommendations_user_idx').on(t.userId,t.createdAt)]);
export const catalogueImportBatches=pgTable('catalogue_import_batches',{id:uuid().defaultRandom().primaryKey(),actorId:uuid('actor_id').references(()=>users.id,{onDelete:'set null'}),importType:text('import_type').notNull(),filename:text().notNull(),status:text().notNull().default('dry_run'),totalRows:integer('total_rows').notNull().default(0),importedRows:integer('imported_rows').notNull().default(0),skippedRows:integer('skipped_rows').notNull().default(0),failedRows:integer('failed_rows').notNull().default(0),createdAt:timestamp('created_at',{withTimezone:true}).notNull().defaultNow(),completedAt:timestamp('completed_at',{withTimezone:true})},t=>[index('catalogue_import_batches_created_idx').on(t.createdAt)]);
export const catalogueImportRows=pgTable('catalogue_import_rows',{id:uuid().defaultRandom().primaryKey(),batchId:uuid('batch_id').notNull().references(()=>catalogueImportBatches.id,{onDelete:'cascade'}),rowNumber:integer('row_number').notNull(),rawData:jsonb('raw_data').notNull().default({}),normalizedData:jsonb('normalized_data').notNull().default({}),status:text().notNull(),errors:jsonb().notNull().default([]),duplicateDetails:jsonb('duplicate_details').notNull().default([]),recordId:uuid('record_id'),createdAt:timestamp('created_at',{withTimezone:true}).notNull().defaultNow()},t=>[unique('catalogue_import_rows_batch_id_row_number_key').on(t.batchId,t.rowNumber),index('catalogue_import_rows_batch_idx').on(t.batchId,t.rowNumber)]);
export const catalogueRecordRevisions=pgTable('catalogue_record_revisions',{id:uuid().defaultRandom().primaryKey(),recordType:text('record_type').notNull(),recordId:uuid('record_id').notNull(),requestedBy:uuid('requested_by').references(()=>users.id,{onDelete:'set null'}),previousState:jsonb('previous_state').notNull(),state:text().notNull().default('in_review'),reviewedBy:uuid('reviewed_by').references(()=>users.id,{onDelete:'set null'}),reviewNotes:text('review_notes'),createdAt:timestamp('created_at',{withTimezone:true}).notNull().defaultNow(),reviewedAt:timestamp('reviewed_at',{withTimezone:true})},t=>[index('catalogue_record_revisions_record_idx').on(t.recordType,t.recordId,t.createdAt)]);
export const catalogueRecordChanges=pgTable('catalogue_record_changes',{id:uuid().defaultRandom().primaryKey(),revisionId:uuid('revision_id').notNull().references(()=>catalogueRecordRevisions.id,{onDelete:'cascade'}),fieldName:text('field_name').notNull(),previousValue:jsonb('previous_value'),newValue:jsonb('new_value'),actorId:uuid('actor_id').references(()=>users.id,{onDelete:'set null'}),verificationStatus:text('verification_status').notNull().default('unverified'),createdAt:timestamp('created_at',{withTimezone:true}).notNull().defaultNow()},t=>[index('catalogue_record_changes_revision_idx').on(t.revisionId,t.createdAt)]);
export const studentCvs=pgTable('student_cvs',{id:uuid().defaultRandom().primaryKey(),userId:uuid('user_id').notNull().references(()=>users.id,{onDelete:'cascade'}),title:text().notNull(),template:text().notNull().default('modern'),document:jsonb().notNull().default({}),archivedAt:timestamp('archived_at',{withTimezone:true}),lastExportAt:timestamp('last_export_at',{withTimezone:true}),createdAt:timestamp('created_at',{withTimezone:true}).notNull().defaultNow(),updatedAt:timestamp('updated_at',{withTimezone:true}).notNull().defaultNow()},t=>[index('student_cvs_user_updated_idx').on(t.userId,t.archivedAt,t.updatedAt)]);
export const studentCvVersions=pgTable('student_cv_versions',{id:uuid().defaultRandom().primaryKey(),cvId:uuid('cv_id').notNull().references(()=>studentCvs.id,{onDelete:'cascade'}),userId:uuid('user_id').notNull().references(()=>users.id,{onDelete:'cascade'}),versionName:text('version_name').notNull().default('Autosave'),title:text().notNull(),template:text().notNull(),document:jsonb().notNull(),contentHash:text('content_hash').notNull(),createdAt:timestamp('created_at',{withTimezone:true}).notNull().defaultNow()},t=>[index('student_cv_versions_owner_idx').on(t.userId,t.cvId,t.createdAt)]);

// Phase D-Extension: restored private planning structures. Legacy comparison_items remains intact.
export const studentScholarshipShortlist=pgTable('student_scholarship_shortlist',{userId:uuid('user_id').notNull().references(()=>users.id,{onDelete:'cascade'}),scholarshipId:uuid('scholarship_id').notNull().references(()=>scholarships.id,{onDelete:'cascade'}),createdAt:timestamp('created_at',{withTimezone:true}).notNull().defaultNow()},t=>[primaryKey({columns:[t.userId,t.scholarshipId]}),index('student_scholarship_shortlist_user_idx').on(t.userId,t.createdAt)]);
export const studentUniversityShortlist=pgTable('student_university_shortlist',{userId:uuid('user_id').notNull().references(()=>users.id,{onDelete:'cascade'}),universityId:uuid('university_id').notNull().references(()=>universities.id,{onDelete:'cascade'}),createdAt:timestamp('created_at',{withTimezone:true}).notNull().defaultNow()},t=>[primaryKey({columns:[t.userId,t.universityId]}),index('student_university_shortlist_user_idx').on(t.userId,t.createdAt)]);
export const studentProgramShortlist=pgTable('student_program_shortlist',{userId:uuid('user_id').notNull().references(()=>users.id,{onDelete:'cascade'}),programId:uuid('program_id').notNull().references(()=>academicPrograms.id,{onDelete:'cascade'}),createdAt:timestamp('created_at',{withTimezone:true}).notNull().defaultNow()},t=>[primaryKey({columns:[t.userId,t.programId]}),index('student_program_shortlist_user_idx').on(t.userId,t.createdAt)]);
export const studentCatalogueComparisonItems=pgTable('student_catalogue_comparison_items',{id:uuid().defaultRandom().primaryKey(),userId:uuid('user_id').notNull().references(()=>users.id,{onDelete:'cascade'}),recordType:text('record_type').notNull(),universityId:uuid('university_id').references(()=>universities.id,{onDelete:'cascade'}),programId:uuid('program_id').references(()=>academicPrograms.id,{onDelete:'cascade'}),scholarshipId:uuid('scholarship_id').references(()=>scholarships.id,{onDelete:'cascade'}),studentNote:text('student_note').notNull().default(''),createdAt:timestamp('created_at',{withTimezone:true}).notNull().defaultNow()},t=>[check('student_catalogue_comparison_target_check',sql`num_nonnulls(${t.universityId},${t.programId},${t.scholarshipId})=1`),check('student_catalogue_comparison_type_target_check',sql`(${t.recordType}='university' AND ${t.universityId} IS NOT NULL AND ${t.programId} IS NULL AND ${t.scholarshipId} IS NULL) OR (${t.recordType}='program' AND ${t.programId} IS NOT NULL AND ${t.universityId} IS NULL AND ${t.scholarshipId} IS NULL) OR (${t.recordType}='scholarship' AND ${t.scholarshipId} IS NOT NULL AND ${t.universityId} IS NULL AND ${t.programId} IS NULL)`),check('student_catalogue_comparison_note_length_check',sql`char_length(${t.studentNote})<=2000`),uniqueIndex('student_catalogue_comparison_university_unique').on(t.userId,t.universityId).where(sql`${t.universityId} IS NOT NULL`),uniqueIndex('student_catalogue_comparison_program_unique').on(t.userId,t.programId).where(sql`${t.programId} IS NOT NULL`),uniqueIndex('student_catalogue_comparison_scholarship_unique').on(t.userId,t.scholarshipId).where(sql`${t.scholarshipId} IS NOT NULL`),index('student_catalogue_comparison_owner_idx').on(t.userId,t.recordType,t.createdAt)]);
export const catalogueCorrectionReports=pgTable('catalogue_correction_reports',{id:uuid().defaultRandom().primaryKey(),recordType:text('record_type').notNull(),recordId:uuid('record_id').notNull(),issueType:text('issue_type').notNull(),fieldName:text('field_name'),sourceId:uuid('source_id'),explanation:text().notNull(),status:text().notNull().default('submitted'),submittedBy:uuid('submitted_by').references(()=>users.id,{onDelete:'set null'}),submittedAt:timestamp('submitted_at',{withTimezone:true}).notNull().defaultNow(),updatedAt:timestamp('updated_at',{withTimezone:true}).notNull().defaultNow()},t=>[check('catalogue_correction_reports_type_check',sql`${t.recordType} IN ('university','program','scholarship')`),check('catalogue_correction_reports_issue_check',sql`${t.issueType} IN ('incorrect_information','broken_official_source','outdated_information','conflicting_information')`),check('catalogue_correction_reports_status_check',sql`${t.status} IN ('submitted','under_review','resolved','not_actionable')`),check('catalogue_correction_reports_explanation_check',sql`char_length(${t.explanation}) BETWEEN 20 AND 2000`),index('catalogue_correction_reports_record_status_idx').on(t.recordType,t.recordId,t.status,t.submittedAt),index('catalogue_correction_reports_owner_idx').on(t.submittedBy,t.submittedAt)]);
export const catalogueCorrectionReportEvents=pgTable('catalogue_correction_report_events',{id:uuid().defaultRandom().primaryKey(),reportId:uuid('report_id').notNull().references(()=>catalogueCorrectionReports.id,{onDelete:'cascade'}),actorId:uuid('actor_id').references(()=>users.id,{onDelete:'set null'}),eventType:text('event_type').notNull(),fromStatus:text('from_status'),toStatus:text('to_status').notNull(),reviewerNote:text('reviewer_note').notNull().default(''),createdAt:timestamp('created_at',{withTimezone:true}).notNull().defaultNow()},t=>[check('catalogue_correction_report_events_type_check',sql`${t.eventType} IN ('report_submitted','status_changed')`),index('catalogue_correction_report_events_history_idx').on(t.reportId,t.createdAt,t.id)]);
export const comparisonSets=pgTable('comparison_sets',{id:uuid().defaultRandom().primaryKey(),userId:uuid('user_id').notNull().references(()=>users.id,{onDelete:'cascade'}),name:text().notNull(),createdAt:timestamp('created_at',{withTimezone:true}).notNull().defaultNow(),updatedAt:timestamp('updated_at',{withTimezone:true}).notNull().defaultNow()},t=>[index('comparison_sets_user_idx').on(t.userId,t.updatedAt)]);
export const comparisonSetItems=pgTable('comparison_set_items',{comparisonSetId:uuid('comparison_set_id').notNull().references(()=>comparisonSets.id,{onDelete:'cascade'}),opportunityId:uuid('opportunity_id').notNull().references(()=>opportunities.id,{onDelete:'cascade'}),createdAt:timestamp('created_at',{withTimezone:true}).notNull().defaultNow()},t=>[primaryKey({columns:[t.comparisonSetId,t.opportunityId]}),index('comparison_set_items_opportunity_idx').on(t.opportunityId)]);
export const studyBudgetScenarios=pgTable('study_budget_scenarios',{id:uuid().defaultRandom().primaryKey(),budgetId:uuid('budget_id').notNull().references(()=>studyBudgets.id,{onDelete:'cascade'}),name:text().notNull(),scenarioType:text('scenario_type').notNull(),tuitionCoveragePercent:numeric('tuition_coverage_percent',{precision:5,scale:2}).notNull().default('0'),annualLivingStipend:numeric('annual_living_stipend',{precision:12,scale:2}),currency:char({length:3}).notNull(),hypothetical:boolean().notNull().default(true),notes:text().notNull().default(''),createdAt:timestamp('created_at',{withTimezone:true}).notNull().defaultNow(),updatedAt:timestamp('updated_at',{withTimezone:true}).notNull().defaultNow()},t=>[index('study_budget_scenarios_budget_idx').on(t.budgetId,t.createdAt)]);
export const pathfinderMilestones=pgTable('pathfinder_milestones',{id:uuid().defaultRandom().primaryKey(),userId:uuid('user_id').notNull().references(()=>users.id,{onDelete:'cascade'}),milestoneKey:text('milestone_key'),title:text().notNull(),description:text().notNull().default(''),modulePath:text('module_path').notNull().default('/app/pathfinder'),sortOrder:integer('sort_order').notNull().default(100),sourceUrl:text('source_url'),dueDate:date('due_date'),status:text().notNull().default('not_started'),isCustom:boolean('is_custom').notNull().default(false),createdAt:timestamp('created_at',{withTimezone:true}).notNull().defaultNow(),updatedAt:timestamp('updated_at',{withTimezone:true}).notNull().defaultNow()},t=>[unique('pathfinder_milestones_user_id_milestone_key_key').on(t.userId,t.milestoneKey),index('pathfinder_milestones_owner_status_idx').on(t.userId,t.status,t.dueDate)]);
export const studentDocuments=pgTable('student_documents',{id:uuid().primaryKey(),userId:uuid('user_id').notNull(),deletedAt:timestamp('deleted_at',{withTimezone:true}),storageProvider:text('storage_provider').notNull().default('postgres'),objectKey:text('object_key'),createdAt:timestamp('created_at',{withTimezone:true}).notNull().defaultNow(),malwareScanStatus:text('malware_scan_status').notNull().default('not_scanned'),malwareScannedAt:timestamp('malware_scanned_at',{withTimezone:true}),malwareScanErrorCode:text('malware_scan_error_code')},t=>[unique('student_documents_id_user_id_unique').on(t.id,t.userId),index('student_documents_malware_scan_idx').on(t.malwareScanStatus,t.createdAt).where(sql`${t.deletedAt} IS NULL AND ${t.malwareScanStatus} IN ('not_scanned','error')`)]);
export const pathfinderTasks=pgTable('pathfinder_tasks',{id:uuid().defaultRandom().primaryKey(),userId:uuid('user_id').notNull().references(()=>users.id,{onDelete:'cascade'}),stageKey:text('stage_key').notNull(),stageOrder:integer('stage_order').notNull(),title:text().notNull(),description:text().notNull().default(''),priority:text().notNull().default('normal'),status:text().notNull().default('not_started'),dueDate:date('due_date'),evidenceTitle:text('evidence_title'),evidenceUrl:text('evidence_url'),completedAt:timestamp('completed_at',{withTimezone:true}),createdAt:timestamp('created_at',{withTimezone:true}).notNull().defaultNow(),updatedAt:timestamp('updated_at',{withTimezone:true}).notNull().defaultNow()},t=>[unique('pathfinder_tasks_id_user_id_key').on(t.id,t.userId),index('pathfinder_tasks_owner_stage_idx').on(t.userId,t.stageOrder,t.status,t.dueDate),check('pathfinder_tasks_stage_order_check',sql`${t.stageOrder} BETWEEN 1 AND 16`),check('pathfinder_tasks_priority_check',sql`${t.priority} IN ('low','normal','high')`),check('pathfinder_tasks_status_check',sql`${t.status} IN ('not_started','in_progress','completed','blocked','cancelled')`)]);
export const pathfinderTaskDependencies=pgTable('pathfinder_task_dependencies',{userId:uuid('user_id').notNull(),taskId:uuid('task_id').notNull(),prerequisiteTaskId:uuid('prerequisite_task_id').notNull(),createdAt:timestamp('created_at',{withTimezone:true}).notNull().defaultNow()},t=>[primaryKey({name:'pathfinder_task_dependencies_pkey',columns:[t.userId,t.taskId,t.prerequisiteTaskId]}),foreignKey({name:'pathfinder_task_dependencies_task_fkey',columns:[t.taskId,t.userId],foreignColumns:[pathfinderTasks.id,pathfinderTasks.userId]}).onDelete('cascade'),foreignKey({name:'pathfinder_task_dependencies_prerequisite_fkey',columns:[t.prerequisiteTaskId,t.userId],foreignColumns:[pathfinderTasks.id,pathfinderTasks.userId]}).onDelete('cascade'),check('pathfinder_task_dependencies_not_self_check',sql`${t.taskId} <> ${t.prerequisiteTaskId}`),index('pathfinder_task_dependencies_prerequisite_idx').on(t.userId,t.prerequisiteTaskId)]);
export const pathfinderTaskDocuments=pgTable('pathfinder_task_documents',{userId:uuid('user_id').notNull(),taskId:uuid('task_id').notNull(),documentId:uuid('document_id').notNull(),createdAt:timestamp('created_at',{withTimezone:true}).notNull().defaultNow()},t=>[primaryKey({name:'pathfinder_task_documents_pkey',columns:[t.userId,t.taskId]}),foreignKey({name:'pathfinder_task_documents_task_fkey',columns:[t.taskId,t.userId],foreignColumns:[pathfinderTasks.id,pathfinderTasks.userId]}).onDelete('cascade'),foreignKey({name:'pathfinder_task_documents_document_fkey',columns:[t.documentId,t.userId],foreignColumns:[studentDocuments.id,studentDocuments.userId]}).onDelete('cascade'),index('pathfinder_task_documents_document_idx').on(t.userId,t.documentId)]);
export const pathfinderTaskEvents=pgTable('pathfinder_task_events',{id:bigint('id',{mode:'number'}).primaryKey().generatedAlwaysAsIdentity(),userId:uuid('user_id').notNull(),taskId:uuid('task_id').notNull(),actorUserId:uuid('actor_user_id').references(()=>users.id,{onDelete:'set null'}),eventType:text('event_type').notNull(),fromStatus:text('from_status'),toStatus:text('to_status'),changes:jsonb('changes').notNull().default({}),createdAt:timestamp('created_at',{withTimezone:true}).notNull().defaultNow()},t=>[foreignKey({name:'pathfinder_task_events_task_fkey',columns:[t.taskId,t.userId],foreignColumns:[pathfinderTasks.id,pathfinderTasks.userId]}).onDelete('cascade'),index('pathfinder_task_events_owner_task_idx').on(t.userId,t.taskId,t.createdAt)]);
export const studentPredeparturePlans=pgTable('student_predeparture_plans',{id:uuid().defaultRandom().primaryKey(),userId:uuid('user_id').notNull().unique().references(()=>users.id,{onDelete:'cascade'}),destinationCountry:char('destination_country',{length:2}),departureDate:date('departure_date'),accommodationStatus:text('accommodation_status').notNull().default('not_recorded'),accommodationName:text('accommodation_name'),accommodationAddress:text('accommodation_address'),flightNumber:text('flight_number'),arrivalAirport:text('arrival_airport'),arrivalAt:timestamp('arrival_at',{withTimezone:true}),insuranceStatus:text('insurance_status').notNull().default('not_recorded'),registrationStatus:text('registration_status').notNull().default('not_recorded'),createdAt:timestamp('created_at',{withTimezone:true}).notNull().defaultNow(),updatedAt:timestamp('updated_at',{withTimezone:true}).notNull().defaultNow()},t=>[check('student_predeparture_plans_accommodation_status_check',sql`${t.accommodationStatus} IN ('not_recorded','researching','booked','arranged')`),check('student_predeparture_plans_insurance_status_check',sql`${t.insuranceStatus} IN ('not_recorded','researching','arranged')`),check('student_predeparture_plans_registration_status_check',sql`${t.registrationStatus} IN ('not_recorded','preparing','ready')`)]);
export const studentPredepartureTasks=pgTable('student_predeparture_tasks',{id:uuid().defaultRandom().primaryKey(),userId:uuid('user_id').notNull().references(()=>users.id,{onDelete:'cascade'}),taskType:text('task_type').notNull(),title:text().notNull(),notes:text().notNull().default(''),dueDate:date('due_date'),status:text().notNull().default('not_started'),sourceTitle:text('source_title'),sourceUrl:text('source_url'),completedAt:timestamp('completed_at',{withTimezone:true}),createdAt:timestamp('created_at',{withTimezone:true}).notNull().defaultNow(),updatedAt:timestamp('updated_at',{withTimezone:true}).notNull().defaultNow()},t=>[unique('student_predeparture_tasks_id_user_id_key').on(t.id,t.userId),index('student_predeparture_tasks_owner_due_idx').on(t.userId,t.dueDate,t.status),check('student_predeparture_tasks_type_check',sql`${t.taskType} IN ('travel','accommodation','flight','insurance','university_registration','emergency','packing','other')`),check('student_predeparture_tasks_status_check',sql`${t.status} IN ('not_started','in_progress','completed','cancelled')`),check('student_predeparture_tasks_completed_at_check',sql`(${t.status}='completed')=(${t.completedAt} IS NOT NULL)`)]);
export const studentPredepartureTaskEvents=pgTable('student_predeparture_task_events',{id:bigint('id',{mode:'number'}).primaryKey().generatedAlwaysAsIdentity(),userId:uuid('user_id').notNull(),taskId:uuid('task_id').notNull(),eventType:text('event_type').notNull(),fromStatus:text('from_status'),toStatus:text('to_status'),changes:jsonb('changes').notNull().default({}),createdAt:timestamp('created_at',{withTimezone:true}).notNull().defaultNow()},t=>[foreignKey({columns:[t.taskId,t.userId],foreignColumns:[studentPredepartureTasks.id,studentPredepartureTasks.userId]}).onDelete('cascade'),index('student_predeparture_task_events_owner_idx').on(t.userId,t.taskId,t.id)]);
export const studentEmergencyContacts=pgTable('student_emergency_contacts',{id:uuid().defaultRandom().primaryKey(),userId:uuid('user_id').notNull().references(()=>users.id,{onDelete:'cascade'}),fullName:text('full_name').notNull(),relationship:text().notNull(),phone:text().notNull(),email:text(),countryCode:char('country_code',{length:2}),createdAt:timestamp('created_at',{withTimezone:true}).notNull().defaultNow(),updatedAt:timestamp('updated_at',{withTimezone:true}).notNull().defaultNow()},t=>[unique('student_emergency_contacts_id_user_id_key').on(t.id,t.userId),index('student_emergency_contacts_owner_idx').on(t.userId,t.createdAt)]);
export const studentVisaCases=pgTable('student_visa_cases',{id:uuid().defaultRandom().primaryKey(),userId:uuid('user_id').notNull().references(()=>users.id,{onDelete:'cascade'}),destinationCountry:char('destination_country',{length:2}).notNull(),institutionName:text('institution_name'),programmeName:text('programme_name'),workflowStatus:text('workflow_status').notNull().default('planning'),appointmentAt:timestamp('appointment_at',{withTimezone:true}),deadline:date(),sourceTitle:text('source_title'),sourceUrl:text('source_url'),privateNotes:text('private_notes').notNull().default(''),createdAt:timestamp('created_at',{withTimezone:true}).notNull().defaultNow(),updatedAt:timestamp('updated_at',{withTimezone:true}).notNull().defaultNow()},t=>[unique('student_visa_cases_id_user_id_key').on(t.id,t.userId),index('student_visa_cases_owner_idx').on(t.userId,t.deadline,t.updatedAt),check('student_visa_cases_workflow_status_check',sql`${t.workflowStatus} IN ('planning','preparing_documents','appointment_booked','student_reported_submitted','student_reported_decision','closed')`)]);
// The migration uses ON DELETE SET NULL(document_id) so the owner key remains
// intact; Drizzle does not model the partial-column action on this composite FK.
export const studentVisaChecklistItems=pgTable('student_visa_checklist_items',{id:uuid().defaultRandom().primaryKey(),userId:uuid('user_id').notNull(),visaCaseId:uuid('visa_case_id').notNull(),itemType:text('item_type').notNull(),title:text().notNull(),notes:text().notNull().default(''),dueDate:date('due_date'),status:text().notNull().default('not_started'),documentId:uuid('document_id'),sourceTitle:text('source_title'),sourceUrl:text('source_url'),completedAt:timestamp('completed_at',{withTimezone:true}),createdAt:timestamp('created_at',{withTimezone:true}).notNull().defaultNow(),updatedAt:timestamp('updated_at',{withTimezone:true}).notNull().defaultNow()},t=>[unique('student_visa_checklist_items_id_user_id_key').on(t.id,t.userId),foreignKey({columns:[t.visaCaseId,t.userId],foreignColumns:[studentVisaCases.id,studentVisaCases.userId]}).onDelete('cascade'),foreignKey({columns:[t.documentId,t.userId],foreignColumns:[studentDocuments.id,studentDocuments.userId]}),index('student_visa_checklist_case_idx').on(t.userId,t.visaCaseId,t.dueDate,t.status)]);
export const studentVisaCaseEvents=pgTable('student_visa_case_events',{id:bigint('id',{mode:'number'}).primaryKey().generatedAlwaysAsIdentity(),userId:uuid('user_id').notNull(),visaCaseId:uuid('visa_case_id').notNull(),eventType:text('event_type').notNull(),fromStatus:text('from_status'),toStatus:text('to_status'),changes:jsonb('changes').notNull().default({}),createdAt:timestamp('created_at',{withTimezone:true}).notNull().defaultNow()},t=>[foreignKey({columns:[t.visaCaseId,t.userId],foreignColumns:[studentVisaCases.id,studentVisaCases.userId]}).onDelete('cascade'),index('student_visa_case_events_owner_idx').on(t.userId,t.visaCaseId,t.id)]);
export const exchangeRateCache=pgTable('exchange_rate_cache',{baseCurrency:char('base_currency',{length:3}).notNull(),quoteCurrency:char('quote_currency',{length:3}).notNull(),rate:numeric({precision:20,scale:10}).notNull(),rateDate:date('rate_date').notNull(),provider:text().notNull(),providerSources:jsonb('provider_sources').notNull().default([]),fetchedAt:timestamp('fetched_at',{withTimezone:true}).notNull().defaultNow()},t=>[primaryKey({columns:[t.baseCurrency,t.quoteCurrency]}),index('exchange_rate_cache_fetched_idx').on(t.fetchedAt)]);

// Phase 2H Phase C global catalogue additions. Existing 49 tables remain authoritative.
export const universityAliases = pgTable('university_aliases', {
  id: uuid().defaultRandom().primaryKey(),
  universityId: uuid('university_id').notNull().references(() => universities.id, { onDelete: 'cascade' }),
  alias: text().notNull(),
  aliasType: text('alias_type').notNull().default('alternate_name'),
  sourceId: uuid('source_id').references(() => universitySources.id, { onDelete: 'restrict' }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, t => [unique('university_aliases_university_id_alias_unique').on(t.universityId, t.alias), index('university_aliases_lookup_idx').on(sql`lower(${t.alias})`)]);

export const universityExternalIdentifiers = pgTable('university_external_identifiers', {
  id: uuid().defaultRandom().primaryKey(),
  universityId: uuid('university_id').notNull().references(() => universities.id, { onDelete: 'cascade' }),
  scheme: text().notNull(),
  jurisdictionCode: char('jurisdiction_code', { length: 2 }),
  identifier: text().notNull(),
  sourceId: uuid('source_id').references(() => universitySources.id, { onDelete: 'restrict' }),
  verifiedAt: timestamp('verified_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, t => [unique('university_external_identifiers_scheme_jurisdiction_code_identifier_key').on(t.scheme, t.jurisdictionCode, t.identifier), index('university_external_identifiers_university_idx').on(t.universityId)]);

export const scholarshipTracks = pgTable('scholarship_tracks', {
  id: uuid().defaultRandom().primaryKey(),
  scholarshipId: uuid('scholarship_id').notNull().references(() => scholarships.id, { onDelete: 'cascade' }),
  trackName: text('track_name').notNull(),
  degreeLevel: text('degree_level').notNull(),
  providerCategory: text('provider_category').notNull().default('unknown'),
  awardBasis: text('award_basis').notNull().default('unknown'),
  destinationScope: text('destination_scope').notNull().default('unknown'),
  description: text().notNull().default(''),
  sourceId: uuid('source_id').references(() => scholarshipSources.id, { onDelete: 'restrict' }),
  sourceCheckedAt: timestamp('source_checked_at', { withTimezone: true }),
  verificationStatus: text('verification_status').notNull().default('unverified'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, t => [
  unique('scholarship_tracks_scholarship_id_degree_level_track_name_key').on(t.scholarshipId, t.degreeLevel, t.trackName),
  check('scholarship_tracks_degree_level_check', sql`${t.degreeLevel} IN ('undergraduate','masters','doctorate','one_tier','postdoctoral','other','unknown')`),
  check('scholarship_tracks_provider_category_check', sql`${t.providerCategory} IN ('government','bilateral','university','intergovernmental','foundation','private','regional','other','unknown')`),
  check('scholarship_tracks_award_basis_check', sql`${t.awardBasis} IN ('merit','need','need_merit','research','tuition_waiver','other','unknown')`),
  check('scholarship_tracks_destination_scope_check', sql`${t.destinationScope} IN ('worldwide','selected','unknown')`),
  index('scholarship_tracks_filter_idx').on(t.degreeLevel, t.providerCategory, t.awardBasis),
  index('scholarship_tracks_scholarship_idx').on(t.scholarshipId),
]);

export const scholarshipTrackDestinations = pgTable('scholarship_track_destinations', {
  trackId: uuid('track_id').notNull().references(() => scholarshipTracks.id, { onDelete: 'cascade' }),
  countryCode: char('country_code', { length: 2 }).notNull(),
  sourceId: uuid('source_id').references(() => scholarshipSources.id, { onDelete: 'restrict' }),
  verificationStatus: text('verification_status').notNull().default('unverified'),
  checkedAt: timestamp('checked_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, t => [primaryKey({ columns: [t.trackId, t.countryCode] }), check('scholarship_track_destinations_country_code_check', sql`${t.countryCode} = upper(${t.countryCode})`), index('scholarship_track_destinations_country_idx').on(t.countryCode, t.trackId)]);

export const scholarshipCycles = pgTable('scholarship_cycles', {
  id: uuid().defaultRandom().primaryKey(),
  trackId: uuid('track_id').notNull().references(() => scholarshipTracks.id, { onDelete: 'cascade' }),
  cycleCode: text('cycle_code').notNull(),
  academicYear: text('academic_year'),
  entryYear: integer('entry_year'),
  cycleStatus: text('cycle_status').notNull().default('unknown'),
  applicationOpensAt: timestamp('application_opens_at', { withTimezone: true }),
  applicationOpensDate: date('application_opens_date'),
  applicationClosesAt: timestamp('application_closes_at', { withTimezone: true }),
  applicationClosesDate: date('application_closes_date'),
  deadlinePrecision: text('deadline_precision').notNull().default('unknown'),
  deadlineTimezone: text('deadline_timezone'),
  localDeadlineText: text('local_deadline_text'),
  deadlineState: text('deadline_state').notNull().default('unknown'),
  applicationUrl: text('application_url'),
  sourceId: uuid('source_id').notNull().references(() => scholarshipSources.id, { onDelete: 'restrict' }),
  verificationStatus: text('verification_status').notNull().default('unverified'),
  checkedAt: timestamp('checked_at', { withTimezone: true }),
  nextReviewAt: timestamp('next_review_at', { withTimezone: true }),
  notes: text().notNull().default(''),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
}, t => [
  unique('scholarship_cycles_track_id_cycle_code_key').on(t.trackId, t.cycleCode),
  check('scholarship_cycles_status_check', sql`${t.cycleStatus} IN ('announced','upcoming','open','closed','cancelled','unknown')`),
  check('scholarship_cycles_deadline_state_check', sql`${t.deadlineState} IN ('published','unannounced','rolling','unknown')`),
  check('scholarship_cycles_time_order_check', sql`${t.applicationOpensAt} IS NULL OR ${t.applicationClosesAt} IS NULL OR ${t.applicationOpensAt} <= ${t.applicationClosesAt}`),
  check('scholarship_cycles_published_deadline_check', sql`${t.deadlineState} <> 'published' OR ${t.applicationClosesAt} IS NOT NULL`),
  check('scholarship_cycles_unannounced_deadline_check', sql`${t.deadlineState} <> 'unannounced' OR ${t.applicationClosesAt} IS NULL`),
  index('scholarship_cycles_track_status_idx').on(t.trackId, t.cycleStatus, t.entryYear),
  index('scholarship_cycles_deadline_idx').on(t.applicationClosesAt),
  index('scholarship_cycles_review_idx').on(t.nextReviewAt, t.verificationStatus),
]);

export const scholarshipCycleOpenEvents = pgTable('scholarship_cycle_open_events', {
  id: uuid().defaultRandom().primaryKey(),
  cycleId: uuid('cycle_id').notNull().references(() => scholarshipCycles.id, { onDelete: 'cascade' }),
  sourceId: uuid('source_id').notNull().references(() => scholarshipSources.id, { onDelete: 'cascade' }),
  eventType: text('event_type').notNull(),
  previousStatus: text('previous_status'),
  occurredAt: timestamp('occurred_at', { withTimezone: true }).notNull().defaultNow(),
}, t => [
  check('scholarship_cycle_open_events_type_check', sql`${t.eventType} IN ('first_observed_open','opened','reopened')`),
  check('scholarship_cycle_open_events_previous_check', sql`(${t.eventType}='first_observed_open' AND ${t.previousStatus} IS NULL) OR (${t.eventType} IN ('opened','reopened') AND ${t.previousStatus} IS NOT NULL AND ${t.previousStatus}<>'open')`),
  index('scholarship_cycle_open_events_cycle_idx').on(t.cycleId, t.occurredAt),
  index('scholarship_cycle_open_events_source_idx').on(t.sourceId, t.occurredAt),
]);

export const scholarshipFundingComponents = pgTable('scholarship_funding_components', {
  id: uuid().defaultRandom().primaryKey(),
  cycleId: uuid('cycle_id').notNull().references(() => scholarshipCycles.id, { onDelete: 'cascade' }),
  componentType: text('component_type').notNull(),
  coverageType: text('coverage_type').notNull().default('unknown'),
  amount: numeric({ precision: 14, scale: 4 }),
  currency: char({ length: 3 }),
  coveragePercent: numeric('coverage_percent', { precision: 5, scale: 2 }),
  amountPeriod: text('amount_period').notNull().default('unknown'),
  coverageText: text('coverage_text').notNull().default(''),
  sourceId: uuid('source_id').notNull().references(() => scholarshipSources.id, { onDelete: 'restrict' }),
  verificationStatus: text('verification_status').notNull().default('unverified'),
  checkedAt: timestamp('checked_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, t => [
  check('scholarship_funding_amount_currency_check', sql`(${t.amount} IS NULL) = (${t.currency} IS NULL)`),
  check('scholarship_funding_percentage_check', sql`${t.coverageType} <> 'percentage' OR ${t.coveragePercent} IS NOT NULL`),
  index('scholarship_funding_cycle_idx').on(t.cycleId, t.componentType),
  index('scholarship_funding_source_idx').on(t.sourceId),
]);

export const catalogueEligibilityRules = pgTable('catalogue_eligibility_rules', {
  id: uuid().defaultRandom().primaryKey(),
  programId: uuid('program_id').references(() => academicPrograms.id, { onDelete: 'cascade' }),
  scholarshipTrackId: uuid('scholarship_track_id').references(() => scholarshipTracks.id, { onDelete: 'cascade' }),
  ruleType: text('rule_type').notNull(),
  operator: text().notNull().default('unknown'),
  valueState: text('value_state').notNull().default('unknown'),
  valueJson: jsonb('value_json'),
  valueText: text('value_text'),
  sourceFamily: text('source_family').notNull(),
  educationSourceId: uuid('education_source_id').references(() => universitySources.id, { onDelete: 'restrict' }),
  scholarshipSourceId: uuid('scholarship_source_id').references(() => scholarshipSources.id, { onDelete: 'restrict' }),
  verificationStatus: text('verification_status').notNull().default('unverified'),
  checkedAt: timestamp('checked_at', { withTimezone: true }),
  academicYear: text('academic_year'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, t => [
  check('catalogue_eligibility_rules_target_check', sql`num_nonnulls(${t.programId}, ${t.scholarshipTrackId}) = 1`),
  check('catalogue_eligibility_rules_source_check', sql`(${t.programId} IS NOT NULL AND ${t.sourceFamily}='education' AND ${t.educationSourceId} IS NOT NULL AND ${t.scholarshipSourceId} IS NULL) OR (${t.scholarshipTrackId} IS NOT NULL AND ${t.sourceFamily}='scholarship' AND ${t.scholarshipSourceId} IS NOT NULL AND ${t.educationSourceId} IS NULL)`),
  check('catalogue_eligibility_rules_value_check', sql`(${t.valueState}='known') = (${t.valueJson} IS NOT NULL OR ${t.valueText} IS NOT NULL)`),
  index('catalogue_eligibility_program_idx').on(t.programId, t.ruleType),
  index('catalogue_eligibility_track_idx').on(t.scholarshipTrackId, t.ruleType),
]);

export const catalogueEligibilityCountries = pgTable('catalogue_eligibility_countries', {
  ruleId: uuid('rule_id').notNull().references(() => catalogueEligibilityRules.id, { onDelete: 'cascade' }),
  countryCode: char('country_code', { length: 2 }).notNull(),
  treatment: text().notNull(),
}, t => [primaryKey({ columns: [t.ruleId, t.countryCode] }), check('catalogue_eligibility_countries_treatment_check', sql`${t.treatment} IN ('included','excluded')`), check('catalogue_eligibility_countries_country_code_check', sql`${t.countryCode} = upper(${t.countryCode})`), index('catalogue_eligibility_countries_country_idx').on(t.countryCode, t.treatment)]);

export const programmeQualificationEquivalencies = pgTable('programme_qualification_equivalencies', {
  id: uuid().defaultRandom().primaryKey(),
  programId: uuid('program_id').notNull().references(() => academicPrograms.id, { onDelete: 'cascade' }),
  countryCode: char('country_code', { length: 2 }).notNull(),
  qualificationName: text('qualification_name').notNull(),
  qualificationBoard: text('qualification_board'),
  equivalencyState: text('equivalency_state').notNull().default('unknown'),
  minimumGradeText: text('minimum_grade_text'),
  minimumGradeValue: numeric('minimum_grade_value', { precision: 12, scale: 4 }),
  gradeScale: text('grade_scale'),
  notes: text().notNull().default(''),
  academicYear: text('academic_year'),
  sourceId: uuid('source_id').notNull().references(() => universitySources.id, { onDelete: 'restrict' }),
  verificationStatus: text('verification_status').notNull().default('unverified'),
  checkedAt: timestamp('checked_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, t => [check('programme_qualification_equivalencies_grade_check', sql`${t.minimumGradeValue} IS NULL OR ${t.minimumGradeValue} >= 0`), check('programme_qualification_equivalencies_country_code_check', sql`${t.countryCode} = upper(${t.countryCode})`), index('programme_qualification_equivalencies_country_idx').on(t.countryCode, t.programId)]);

export const catalogueApplicationRoutes = pgTable('catalogue_application_routes', {
  id: uuid().defaultRandom().primaryKey(),
  programId: uuid('program_id').references(() => academicPrograms.id, { onDelete: 'cascade' }),
  scholarshipCycleId: uuid('scholarship_cycle_id').references(() => scholarshipCycles.id, { onDelete: 'cascade' }),
  routeType: text('route_type').notNull(),
  sequenceNumber: integer('sequence_number').notNull().default(1),
  label: text().notNull(),
  url: text(),
  required: boolean().notNull().default(true),
  sourceFamily: text('source_family').notNull(),
  educationSourceId: uuid('education_source_id').references(() => universitySources.id, { onDelete: 'restrict' }),
  scholarshipSourceId: uuid('scholarship_source_id').references(() => scholarshipSources.id, { onDelete: 'restrict' }),
  routeStatus: text('route_status').notNull().default('unknown'),
  checkedAt: timestamp('checked_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, t => [
  check('catalogue_application_routes_target_check', sql`num_nonnulls(${t.programId}, ${t.scholarshipCycleId}) = 1`),
  check('catalogue_application_routes_source_check', sql`(${t.programId} IS NOT NULL AND ${t.sourceFamily}='education' AND ${t.educationSourceId} IS NOT NULL AND ${t.scholarshipSourceId} IS NULL) OR (${t.scholarshipCycleId} IS NOT NULL AND ${t.sourceFamily}='scholarship' AND ${t.scholarshipSourceId} IS NOT NULL AND ${t.educationSourceId} IS NULL)`),
  index('catalogue_application_routes_program_idx').on(t.programId, t.sequenceNumber),
  index('catalogue_application_routes_cycle_idx').on(t.scholarshipCycleId, t.sequenceNumber),
]);

export const catalogueApplicationDeadlines = pgTable('catalogue_application_deadlines', {
  id: uuid().defaultRandom().primaryKey(),
  routeId: uuid('route_id').notNull().references(() => catalogueApplicationRoutes.id, { onDelete: 'cascade' }),
  deadlineStage: text('deadline_stage').notNull(),
  deadlineState: text('deadline_state').notNull().default('unknown'),
  deadlineAt: timestamp('deadline_at', { withTimezone: true }),
  deadlineDate: date('deadline_date'),
  deadlineTimezone: text('deadline_timezone'),
  localDeadlineText: text('local_deadline_text'),
  precision: text().notNull().default('unknown'),
  sourceFamily: text('source_family').notNull(),
  educationSourceId: uuid('education_source_id').references(() => universitySources.id, { onDelete: 'restrict' }),
  scholarshipSourceId: uuid('scholarship_source_id').references(() => scholarshipSources.id, { onDelete: 'restrict' }),
  verificationStatus: text('verification_status').notNull().default('unverified'),
  checkedAt: timestamp('checked_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, t => [
  check('catalogue_application_deadlines_published_check', sql`(${t.deadlineState}='published') = (${t.deadlineAt} IS NOT NULL)`),
  check('catalogue_application_deadlines_source_check', sql`(${t.sourceFamily}='education' AND ${t.educationSourceId} IS NOT NULL AND ${t.scholarshipSourceId} IS NULL) OR (${t.sourceFamily}='scholarship' AND ${t.scholarshipSourceId} IS NOT NULL AND ${t.educationSourceId} IS NULL)`),
  check('catalogue_application_deadlines_unannounced_check', sql`${t.deadlineState} <> 'unannounced' OR ${t.deadlineAt} IS NULL`),
  index('catalogue_application_deadlines_route_idx').on(t.routeId, t.deadlineStage),
  index('catalogue_application_deadlines_due_idx').on(t.deadlineAt),
]);

export const catalogueSourceReviews = pgTable('catalogue_source_reviews', {
  id: uuid().defaultRandom().primaryKey(),
  educationSourceId: uuid('education_source_id').references(() => universitySources.id, { onDelete: 'cascade' }),
  scholarshipSourceId: uuid('scholarship_source_id').references(() => scholarshipSources.id, { onDelete: 'cascade' }),
  outcome: text().notNull(),
  checkedAt: timestamp('checked_at', { withTimezone: true }).notNull().defaultNow(),
  nextReviewAt: timestamp('next_review_at', { withTimezone: true }),
  reviewedBy: uuid('reviewed_by').references(() => users.id, { onDelete: 'set null' }),
  evidenceNote: text('evidence_note').notNull().default(''),
  snapshotSha256: char('snapshot_sha256', { length: 64 }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, t => [
  check('catalogue_source_reviews_source_check', sql`num_nonnulls(${t.educationSourceId}, ${t.scholarshipSourceId}) = 1`),
  check('catalogue_source_reviews_hash_check', sql`${t.snapshotSha256} IS NULL OR ${t.snapshotSha256} ~ '^[0-9a-f]{64}$'`),
  index('catalogue_source_reviews_education_idx').on(t.educationSourceId, t.checkedAt),
  index('catalogue_source_reviews_scholarship_idx').on(t.scholarshipSourceId, t.checkedAt),
]);

export const catalogueSourceMetadata = pgTable('catalogue_source_metadata', {
  id: uuid().defaultRandom().primaryKey(),
  educationSourceId: uuid('education_source_id').references(() => universitySources.id, { onDelete: 'cascade' }).unique(),
  scholarshipSourceId: uuid('scholarship_source_id').references(() => scholarshipSources.id, { onDelete: 'cascade' }).unique(),
  accessMethod: text('access_method').notNull().default('manual'),
  licenceName: text('licence_name'),
  licenceVersion: text('licence_version'),
  licenceUrl: text('licence_url'),
  licenceScope: text('licence_scope'),
  attributionRequired: boolean('attribution_required'),
  automationPermitted: text('automation_permitted').notNull().default('unknown'),
  updateCadence: text('update_cadence'),
  reportingPeriod: text('reporting_period'),
  checkedAt: timestamp('checked_at', { withTimezone: true }),
  notes: text().notNull().default(''),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, t => [
  check('catalogue_source_metadata_source_check', sql`num_nonnulls(${t.educationSourceId}, ${t.scholarshipSourceId}) = 1`),
  index('catalogue_source_metadata_licence_idx').on(t.automationPermitted, t.accessMethod),
]);

export const intelligenceSourceSnapshots = pgTable('intelligence_source_snapshots', {
  id: uuid().defaultRandom().primaryKey(),
  educationSourceId: uuid('education_source_id').references(() => universitySources.id, { onDelete: 'cascade' }),
  scholarshipSourceId: uuid('scholarship_source_id').references(() => scholarshipSources.id, { onDelete: 'cascade' }),
  snapshotSha256: char('snapshot_sha256', { length: 64 }).notNull(),
  capturedAt: timestamp('captured_at', { withTimezone: true }).notNull().defaultNow(),
  changedFromPrevious: boolean('changed_from_previous').notNull().default(false),
  changeSummary: text('change_summary').notNull().default(''),
  capturedBy: uuid('captured_by').references(() => users.id, { onDelete: 'set null' }),
}, t => [
  check('intelligence_source_snapshots_source_check', sql`num_nonnulls(${t.educationSourceId}, ${t.scholarshipSourceId}) = 1`),
  check('intelligence_source_snapshots_hash_check', sql`${t.snapshotSha256} ~ '^[0-9a-f]{64}$'`),
  index('intelligence_source_snapshots_education_idx').on(t.educationSourceId, t.capturedAt),
  index('intelligence_source_snapshots_scholarship_idx').on(t.scholarshipSourceId, t.capturedAt),
]);

export const intelligenceMatchRuns = pgTable('intelligence_match_runs', {
  id: uuid().defaultRandom().primaryKey(),
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  subjectType: text('subject_type').notNull(),
  subjectId: uuid('subject_id').notNull(),
  score: integer().notNull(),
  eligibilityStatus: text('eligibility_status').notNull(),
  breakdown: jsonb().notNull().default({}),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, t => [index('intelligence_match_runs_user_idx').on(t.userId, t.createdAt), index('intelligence_match_runs_subject_idx').on(t.subjectType, t.subjectId, t.createdAt)]);

export const catalogueExternalKeys = pgTable('catalogue_external_keys', {
  id: uuid().defaultRandom().primaryKey(),
  sourceSystem: text('source_system').notNull(),
  externalKey: text('external_key').notNull(),
  universityId: uuid('university_id').references(() => universities.id, { onDelete: 'cascade' }),
  programId: uuid('program_id').references(() => academicPrograms.id, { onDelete: 'cascade' }),
  scholarshipId: uuid('scholarship_id').references(() => scholarships.id, { onDelete: 'cascade' }),
  scholarshipTrackId: uuid('scholarship_track_id').references(() => scholarshipTracks.id, { onDelete: 'cascade' }),
  scholarshipCycleId: uuid('scholarship_cycle_id').references(() => scholarshipCycles.id, { onDelete: 'cascade' }),
  applicationRouteId: uuid('application_route_id').references(() => catalogueApplicationRoutes.id, { onDelete: 'cascade' }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, t => [
  unique('catalogue_external_keys_source_system_external_key_key').on(t.sourceSystem, t.externalKey),
  check('catalogue_external_keys_one_target_check', sql`num_nonnulls(${t.universityId},${t.programId},${t.scholarshipId},${t.scholarshipTrackId},${t.scholarshipCycleId},${t.applicationRouteId})=1`),
  index('catalogue_external_keys_university_idx').on(t.universityId),
  index('catalogue_external_keys_program_idx').on(t.programId),
  index('catalogue_external_keys_scholarship_idx').on(t.scholarshipId),
  index('catalogue_external_keys_track_idx').on(t.scholarshipTrackId),
  index('catalogue_external_keys_cycle_idx').on(t.scholarshipCycleId),
  index('catalogue_external_keys_route_idx').on(t.applicationRouteId),
]);

export const catalogueImportBundles = pgTable('catalogue_import_bundles', {
  batchId: uuid('batch_id').primaryKey().references(() => catalogueImportBatches.id, { onDelete: 'cascade' }),
  sourceSystem: text('source_system').notNull(),
  manifestSha256: char('manifest_sha256', { length: 64 }).notNull(),
  manifest: jsonb().notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  confirmedAt: timestamp('confirmed_at', { withTimezone: true }),
});

export const catalogueImportBundleFiles = pgTable('catalogue_import_bundle_files', {
  batchId: uuid('batch_id').notNull().references(() => catalogueImportBatches.id, { onDelete: 'cascade' }),
  fileName: text('file_name').notNull(),
  fileType: text('file_type').notNull(),
  fileOrder: integer('file_order').notNull(),
  sha256: char({ length: 64 }).notNull(),
  rowCount: integer('row_count').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, t => [
  primaryKey({ columns: [t.batchId, t.fileName] }),
  unique('catalogue_import_bundle_files_batch_id_file_order_key').on(t.batchId, t.fileOrder),
  index('catalogue_import_bundle_files_type_idx').on(t.batchId, t.fileType, t.fileOrder),
]);

export const reviewerDecisionLedger = pgTable('reviewer_decision_ledger', {
  id: uuid().defaultRandom().primaryKey(),
  referenceType: text('reference_type').notNull(),
  referenceId: text('reference_id').notNull(),
  entityId: text('entity_id').notNull(),
  reviewerId: uuid('reviewer_id').notNull().references(() => users.id, { onDelete: 'restrict' }),
  decisionType: text('decision_type').notNull(),
  rationale: text().notNull(),
  evidenceSha256: char('evidence_sha256', { length: 64 }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  supersedesDecisionId: uuid('supersedes_decision_id'),
  auditMetadata: jsonb('audit_metadata').notNull().default({}),
});

// V-final commercial, CRM and pilot foundations. Payment and paid-plan activation
// remain deliberately unimplemented until owner approval and provider onboarding.
export const subscriptionPlans = pgTable('subscription_plans', {
  code: text().primaryKey(), name: text().notNull(), status: text().notNull(), isPermanent: boolean('is_permanent').notNull().default(false),
  billingInterval: text('billing_interval').notNull().default('none'), priceAmount: numeric('price_amount',{precision:12,scale:2}), priceCurrency: char('price_currency',{length:3}),
  entitlements: jsonb().notNull().default({}), createdAt: timestamp('created_at',{withTimezone:true}).notNull().defaultNow(), updatedAt: timestamp('updated_at',{withTimezone:true}).notNull().defaultNow(),
});
export const userSubscriptions = pgTable('user_subscriptions', {
  userId: uuid('user_id').primaryKey().references(()=>users.id,{onDelete:'cascade'}), planCode: text('plan_code').notNull().references(()=>subscriptionPlans.code,{onDelete:'restrict'}), status: text().notNull(),
  startsAt: timestamp('starts_at',{withTimezone:true}).notNull().defaultNow(), endsAt: timestamp('ends_at',{withTimezone:true}), renewsAt: timestamp('renews_at',{withTimezone:true}), graceUntil: timestamp('grace_until',{withTimezone:true}),
  cancelledAt: timestamp('cancelled_at',{withTimezone:true}), provider: text(), createdAt: timestamp('created_at',{withTimezone:true}).notNull().defaultNow(), updatedAt: timestamp('updated_at',{withTimezone:true}).notNull().defaultNow(),
},t=>[index('user_subscriptions_plan_status_idx').on(t.planCode,t.status)]);
export const subscriptionEvents = pgTable('subscription_events', {
  id: uuid().defaultRandom().primaryKey(), userId: uuid('user_id').notNull().references(()=>users.id,{onDelete:'cascade'}), actorId: uuid('actor_id').references(()=>users.id,{onDelete:'set null'}),
  eventType: text('event_type').notNull(), fromPlanCode: text('from_plan_code'), toPlanCode: text('to_plan_code'), metadata: jsonb().notNull().default({}), createdAt: timestamp('created_at',{withTimezone:true}).notNull().defaultNow(),
},t=>[index('subscription_events_user_created_idx').on(t.userId,t.createdAt)]);
export const billingTransactions = pgTable('billing_transactions', {
  id: uuid().defaultRandom().primaryKey(), userId: uuid('user_id').notNull().references(()=>users.id,{onDelete:'cascade'}), planCode: text('plan_code').references(()=>subscriptionPlans.code,{onDelete:'restrict'}),
  provider: text().notNull(), providerReference: text('provider_reference'), providerEventId: text('provider_event_id'), idempotencyKey: text('idempotency_key').notNull().unique(),
  transactionType: text('transaction_type').notNull(), status: text().notNull(), amount: numeric({precision:12,scale:2}).notNull(), currency: char({length:3}).notNull(), invoiceNumber: text('invoice_number'),
  payloadSha256: char('payload_sha256',{length:64}), occurredAt: timestamp('occurred_at',{withTimezone:true}), createdAt: timestamp('created_at',{withTimezone:true}).notNull().defaultNow(),
},t=>[index('billing_transactions_user_created_idx').on(t.userId,t.createdAt),uniqueIndex('billing_transactions_provider_event_unique').on(t.provider,t.providerEventId)]);
export const crmLeads = pgTable('crm_leads', {
  id: uuid().defaultRandom().primaryKey(), contactMessageId: uuid('contact_message_id').notNull().references(()=>contactMessages.id,{onDelete:'cascade'}).unique(), segment: text().notNull(), status: text().notNull().default('new'), priority: text().notNull().default('normal'), source: text().notNull().default('public_website'),
  organizationName: text('organization_name'), assignedTo: uuid('assigned_to').references(()=>users.id,{onDelete:'set null'}), createdAt: timestamp('created_at',{withTimezone:true}).notNull().defaultNow(), updatedAt: timestamp('updated_at',{withTimezone:true}).notNull().defaultNow(),
},t=>[index('crm_leads_pipeline_idx').on(t.segment,t.status,t.createdAt),index('crm_leads_assignee_idx').on(t.assignedTo,t.status,t.createdAt)]);
export const crmLeadActivities = pgTable('crm_lead_activities', {
  id: uuid().defaultRandom().primaryKey(), leadId: uuid('lead_id').notNull().references(()=>crmLeads.id,{onDelete:'cascade'}), actorId: uuid('actor_id').references(()=>users.id,{onDelete:'set null'}), activityType: text('activity_type').notNull(), content: text().notNull(), createdAt: timestamp('created_at',{withTimezone:true}).notNull().defaultNow(),
},t=>[index('crm_lead_activities_timeline_idx').on(t.leadId,t.createdAt)]);
export const crmTasks = pgTable('crm_tasks', {
  id: uuid().defaultRandom().primaryKey(), leadId: uuid('lead_id').notNull().references(()=>crmLeads.id,{onDelete:'cascade'}), assignedTo: uuid('assigned_to').references(()=>users.id,{onDelete:'set null'}), createdBy: uuid('created_by').references(()=>users.id,{onDelete:'set null'}),
  title: text().notNull(), dueAt: timestamp('due_at',{withTimezone:true}), completedAt: timestamp('completed_at',{withTimezone:true}), createdAt: timestamp('created_at',{withTimezone:true}).notNull().defaultNow(), updatedAt: timestamp('updated_at',{withTimezone:true}).notNull().defaultNow(),
},t=>[index('crm_tasks_due_idx').on(t.assignedTo,t.dueAt)]);
export const pilotFeedback = pgTable('pilot_feedback', {
  id: uuid().defaultRandom().primaryKey(), userId: uuid('user_id').references(()=>users.id,{onDelete:'set null'}), audience: text().notNull(), productArea: text('product_area').notNull(), rating: integer(), comment: text().notNull().default(''), createdAt: timestamp('created_at',{withTimezone:true}).notNull().defaultNow(),
},t=>[index('pilot_feedback_created_idx').on(t.createdAt)]);

// Workspace CRM tables are owned by the workspace migration lineage. These
// declarations keep application queries and typed schema inspection aligned.
export const customerWorkspaces = pgTable('customer_workspaces', {
  id: uuid().primaryKey(),
});
export const workspaceMemberships = pgTable('workspace_memberships', {
  workspaceId: uuid('workspace_id').notNull().references(()=>customerWorkspaces.id,{onDelete:'cascade'}),
  userId: uuid('user_id').notNull().references(()=>users.id,{onDelete:'cascade'}),
}, t=>[primaryKey({columns:[t.workspaceId,t.userId]})]);
export const workspaceInstitutionVerifications = pgTable('workspace_institution_verifications', {
  id: uuid().defaultRandom().primaryKey(), workspaceId: uuid('workspace_id').notNull().unique().references(()=>customerWorkspaces.id,{onDelete:'cascade'}),
  institutionLegalName: text('institution_legal_name').notNull(), countryCode: char('country_code',{length:2}).notNull(), officialWebsiteUrl: text('official_website_url').notNull(), evidenceSourceUrl: text('evidence_source_url').notNull(), registrationReference: text('registration_reference'), status: text().notNull().default('pending'), submittedBy: uuid('submitted_by').references(()=>users.id,{onDelete:'set null'}), submittedAt: timestamp('submitted_at',{withTimezone:true}).notNull().defaultNow(), reviewedBy: uuid('reviewed_by').references(()=>users.id,{onDelete:'set null'}), reviewedAt: timestamp('reviewed_at',{withTimezone:true}), reviewerNote: text('reviewer_note'), reviewedSourceUrl: text('reviewed_source_url'), createdAt: timestamp('created_at',{withTimezone:true}).notNull().defaultNow(), updatedAt: timestamp('updated_at',{withTimezone:true}).notNull().defaultNow(),
},t=>[unique('workspace_institution_verifications_workspace_id_id_key').on(t.workspaceId,t.id),index('workspace_institution_verifications_queue_idx').on(t.status,t.submittedAt).where(sql`${t.status}='pending'`),check('workspace_institution_verifications_status_check',sql`${t.status} IN ('pending','needs_information','verified','rejected')`)]);
export const workspaceInstitutionVerificationEvents = pgTable('workspace_institution_verification_events', {
  id: uuid().defaultRandom().primaryKey(), workspaceId: uuid('workspace_id').notNull(), verificationId: uuid('verification_id').notNull(), actorId: uuid('actor_id').references(()=>users.id,{onDelete:'set null'}), eventType: text('event_type').notNull(), fromStatus: text('from_status'), toStatus: text('to_status').notNull(), summary: text().notNull().default(''), sourceUrl: text('source_url'), createdAt: timestamp('created_at',{withTimezone:true}).notNull().defaultNow(),
},t=>[foreignKey({columns:[t.workspaceId,t.verificationId],foreignColumns:[workspaceInstitutionVerifications.workspaceId,workspaceInstitutionVerifications.id]}).onDelete('cascade'),index('workspace_institution_verification_events_history_idx').on(t.workspaceId,t.verificationId,t.createdAt,t.id)]);
export const workspaceAgencyLeads = pgTable('workspace_agency_leads', {
  id: uuid().defaultRandom().primaryKey(),
  workspaceId: uuid('workspace_id').notNull().references(()=>customerWorkspaces.id,{onDelete:'cascade'}),
  contactName: text('contact_name').notNull(), contactEmail: text('contact_email'), organizationName: text('organization_name'),
  source: text().notNull().default('manual'), stage: text().notNull().default('new'), priority: text().notNull().default('normal'), contactPermission: text('contact_permission').notNull().default('unconfirmed'),
  interestCountry: char('interest_country',{length:2}), interestArea: text('interest_area'), assignedCounsellorId: uuid('assigned_counsellor_id').references(()=>users.id,{onDelete:'set null'}), createdBy: uuid('created_by').references(()=>users.id,{onDelete:'set null'}),
  createdAt: timestamp('created_at',{withTimezone:true}).notNull().defaultNow(), updatedAt: timestamp('updated_at',{withTimezone:true}).notNull().defaultNow(),
}, t=>[
  unique('workspace_agency_leads_workspace_id_id_key').on(t.workspaceId,t.id),
  uniqueIndex('workspace_agency_leads_email_unique').on(t.workspaceId,sql`lower(${t.contactEmail})`).where(sql`${t.contactEmail} IS NOT NULL`),
  index('workspace_agency_leads_stage_idx').on(t.workspaceId,t.stage,t.createdAt),
  index('workspace_agency_leads_counsellor_idx').on(t.workspaceId,t.assignedCounsellorId,t.stage,t.updatedAt),
  check('workspace_agency_leads_contact_email_check',sql`${t.contactEmail} IS NULL OR (${t.contactEmail}=lower(btrim(${t.contactEmail})) AND length(${t.contactEmail})<=254)`),
  check('workspace_agency_leads_stage_check',sql`${t.stage} IN ('new','contacted','qualified','consultation','application_support','converted','lost')`),
  check('workspace_agency_leads_contact_permission_check',sql`${t.contactPermission} IN ('unconfirmed','requested_contact','do_not_contact')`),
]);
export const workspaceAgencyLeadActivities = pgTable('workspace_agency_lead_activities', {
  id: uuid().defaultRandom().primaryKey(), workspaceId: uuid('workspace_id').notNull(), leadId: uuid('lead_id').notNull(), actorId: uuid('actor_id').references(()=>users.id,{onDelete:'set null'}),
  activityType: text('activity_type').notNull(), content: text().notNull(), createdAt: timestamp('created_at',{withTimezone:true}).notNull().defaultNow(),
}, t=>[
  foreignKey({columns:[t.workspaceId,t.leadId],foreignColumns:[workspaceAgencyLeads.workspaceId,workspaceAgencyLeads.id]}).onDelete('cascade'),
  index('workspace_agency_lead_activity_timeline_idx').on(t.workspaceId,t.leadId,t.createdAt),
]);
export const workspaceAgencyFollowUpTasks = pgTable('workspace_agency_follow_up_tasks', {
  id: uuid().defaultRandom().primaryKey(), workspaceId: uuid('workspace_id').notNull(), leadId: uuid('lead_id').notNull(), assignedCounsellorId: uuid('assigned_counsellor_id').references(()=>users.id,{onDelete:'set null'}), createdBy: uuid('created_by').references(()=>users.id,{onDelete:'set null'}),
  title: text().notNull(), dueAt: timestamp('due_at',{withTimezone:true}), completedAt: timestamp('completed_at',{withTimezone:true}), createdAt: timestamp('created_at',{withTimezone:true}).notNull().defaultNow(), updatedAt: timestamp('updated_at',{withTimezone:true}).notNull().defaultNow(),
}, t=>[
  foreignKey({columns:[t.workspaceId,t.leadId],foreignColumns:[workspaceAgencyLeads.workspaceId,workspaceAgencyLeads.id]}).onDelete('cascade'),
  index('workspace_agency_follow_up_open_due_idx').on(t.workspaceId,t.assignedCounsellorId,t.dueAt).where(sql`${t.completedAt} IS NULL`),
]);
// Institution operations remain private workspace data. Partial SET NULL
// composite programme references and active-workspace guards are enforced by
// migration SQL because Drizzle's declaration API does not model those actions.
export const workspaceInstitutionProgrammes = pgTable('workspace_institution_programmes', {
  id: uuid().defaultRandom().primaryKey(), workspaceId: uuid('workspace_id').notNull().references(()=>customerWorkspaces.id,{onDelete:'cascade'}),
  title: text().notNull(), awardLevel: text('award_level'), subjectArea: text('subject_area'), campus: text(), intake: text(), durationText: text('duration_text'), teachingLanguage: text('teaching_language'),
  tuitionAmount: numeric('tuition_amount',{precision:14,scale:2}), tuitionCurrency: char('tuition_currency',{length:3}), applicationDeadline: date('application_deadline'), sourceUrl: text('source_url'), lifecycle: text().notNull().default('draft'), verificationStatus: text('verification_status').notNull().default('institution_entered_unverified'),
  createdBy: uuid('created_by').references(()=>users.id,{onDelete:'set null'}), createdAt: timestamp('created_at',{withTimezone:true}).notNull().defaultNow(), updatedAt: timestamp('updated_at',{withTimezone:true}).notNull().defaultNow(),
},t=>[
  unique('workspace_institution_programmes_workspace_id_id_key').on(t.workspaceId,t.id),
  index('workspace_institution_programmes_lifecycle_idx').on(t.workspaceId,t.lifecycle,t.createdAt),
  check('workspace_institution_programmes_verification_check',sql`${t.verificationStatus}='institution_entered_unverified'`),
  check('workspace_institution_programmes_tuition_pair_check',sql`(${t.tuitionAmount} IS NULL)=(${t.tuitionCurrency} IS NULL)`),
]);
export const workspaceInstitutionEnquiries = pgTable('workspace_institution_enquiries', {
  id: uuid().defaultRandom().primaryKey(), workspaceId: uuid('workspace_id').notNull().references(()=>customerWorkspaces.id,{onDelete:'cascade'}), programmeId: uuid('programme_id'),
  contactName: text('contact_name').notNull(), contactEmail: text('contact_email'), countryCode: char('country_code',{length:2}), message: text().notNull().default(''), source: text().notNull().default('manual'), contactPermission: text('contact_permission').notNull().default('unconfirmed'), status: text().notNull().default('new'),
  createdBy: uuid('created_by').references(()=>users.id,{onDelete:'set null'}), createdAt: timestamp('created_at',{withTimezone:true}).notNull().defaultNow(), updatedAt: timestamp('updated_at',{withTimezone:true}).notNull().defaultNow(),
},t=>[
  unique('workspace_institution_enquiries_workspace_id_id_key').on(t.workspaceId,t.id),
  uniqueIndex('workspace_institution_enquiries_student_active_unique').on(t.workspaceId,t.programmeId,t.createdBy).where(sql`${t.source}='student_portal' AND ${t.status} NOT IN ('closed','withdrawn') AND ${t.createdBy} IS NOT NULL`),
  index('workspace_institution_enquiries_status_idx').on(t.workspaceId,t.status,t.createdAt),
  index('workspace_institution_enquiries_programme_idx').on(t.workspaceId,t.programmeId,t.createdAt),
  check('workspace_institution_enquiries_source_check',sql`${t.source} IN ('institution_website','event','referral','manual','other','student_portal')`),
  check('workspace_institution_enquiries_contact_permission_check',sql`${t.contactPermission} IN ('unconfirmed','requested_contact','do_not_contact')`),
]);
export const workspaceInstitutionApplications = pgTable('workspace_institution_applications', {
  id: uuid().defaultRandom().primaryKey(), workspaceId: uuid('workspace_id').notNull().references(()=>customerWorkspaces.id,{onDelete:'cascade'}), enquiryId: uuid('enquiry_id').notNull(), programmeId: uuid('programme_id'),
  status: text().notNull().default('received'), decisionNotes: text('decision_notes').notNull().default(''), submittedAt: timestamp('submitted_at',{withTimezone:true}), createdBy: uuid('created_by').references(()=>users.id,{onDelete:'set null'}),
  createdAt: timestamp('created_at',{withTimezone:true}).notNull().defaultNow(), updatedAt: timestamp('updated_at',{withTimezone:true}).notNull().defaultNow(),
},t=>[
  unique('workspace_institution_applications_workspace_id_id_key').on(t.workspaceId,t.id),
  unique('workspace_institution_applications_enquiry_unique').on(t.workspaceId,t.enquiryId),
  index('workspace_institution_applications_status_idx').on(t.workspaceId,t.status,t.updatedAt),
]);

export const countryVisaGuidanceSources = pgTable('country_visa_guidance_sources', {
  id: uuid().defaultRandom().primaryKey(), countryCode: char('country_code',{length:2}).notNull(), sourceTitle: text('source_title').notNull(), officialOrganization: text('official_organization').notNull(), sourceUrl: text('source_url').notNull(), guidanceSummary: text('guidance_summary').notNull(), status: text().notNull().default('draft'), createdBy: uuid('created_by').references(()=>users.id,{onDelete:'set null'}), reviewedBy: uuid('reviewed_by').references(()=>users.id,{onDelete:'set null'}), reviewerNote: text('reviewer_note'), sourceCheckedAt: timestamp('source_checked_at',{withTimezone:true}), nextReviewAt: timestamp('next_review_at',{withTimezone:true}), publishedAt: timestamp('published_at',{withTimezone:true}), createdAt: timestamp('created_at',{withTimezone:true}).notNull().defaultNow(), updatedAt: timestamp('updated_at',{withTimezone:true}).notNull().defaultNow(),
},t=>[unique('country_visa_guidance_sources_country_code_source_url_key').on(t.countryCode,t.sourceUrl),index('country_visa_guidance_lookup_idx').on(t.countryCode,t.nextReviewAt).where(sql`${t.status}='published'`),index('country_visa_guidance_review_idx').on(t.status,t.countryCode,t.createdAt).where(sql`${t.status}<>'archived'`),check('country_visa_guidance_sources_country_code_check',sql`${t.countryCode} ~ '^[A-Z]{2}$'`),check('country_visa_guidance_sources_url_check',sql`${t.sourceUrl} ~ '^https://'`),check('country_visa_guidance_sources_summary_check',sql`length(btrim(${t.guidanceSummary})) BETWEEN 80 AND 4000`),check('country_visa_guidance_sources_published_check',sql`${t.status}<>'published' OR (${t.reviewedBy} IS NOT NULL AND ${t.reviewerNote} IS NOT NULL AND length(btrim(${t.reviewerNote}))>=20 AND ${t.sourceCheckedAt} IS NOT NULL AND ${t.nextReviewAt} IS NOT NULL AND ${t.publishedAt} IS NOT NULL)`) ]);
export const countryVisaGuidanceEvents = pgTable('country_visa_guidance_events', {
  id: bigint('id',{mode:'number'}).primaryKey().generatedAlwaysAsIdentity(), sourceId: uuid('source_id').notNull().references(()=>countryVisaGuidanceSources.id,{onDelete:'cascade'}), actorId: uuid('actor_id').references(()=>users.id,{onDelete:'set null'}), eventType: text('event_type').notNull(), fromStatus: text('from_status'), toStatus: text('to_status').notNull(), summary: text().notNull().default(''), createdAt: timestamp('created_at',{withTimezone:true}).notNull().defaultNow(),
},t=>[index('country_visa_guidance_events_history_idx').on(t.sourceId,t.id),check('country_visa_guidance_events_type_check',sql`${t.eventType} IN ('candidate_created','published','revised','archived')`),check('country_visa_guidance_events_status_check',sql`${t.toStatus} IN ('draft','published','archived')`) ]);

export const paymentCheckoutSessions=pgTable('payment_checkout_sessions',{
  id:uuid().defaultRandom().primaryKey(),transactionId:uuid('transaction_id').notNull().references(()=>billingTransactions.id,{onDelete:'restrict'}),userId:uuid('user_id').notNull().references(()=>users.id,{onDelete:'cascade'}),provider:text().notNull(),transactionReference:text('transaction_reference').notNull().unique(),orderReference:text('order_reference').notNull().unique(),providerSessionKey:text('provider_session_key'),providerValidationId:text('provider_validation_id').unique(),status:text().notNull().default('pending'),expiresAt:timestamp('expires_at',{withTimezone:true}).notNull(),validatedAt:timestamp('validated_at',{withTimezone:true}),failureCode:text('failure_code'),createdAt:timestamp('created_at',{withTimezone:true}).notNull().defaultNow(),updatedAt:timestamp('updated_at',{withTimezone:true}).notNull().defaultNow(),
},t=>[index('payment_checkout_user_idx').on(t.userId,t.createdAt),index('payment_checkout_pending_idx').on(t.expiresAt,t.createdAt).where(sql`${t.status} IN ('pending','processing')`),check('payment_checkout_status_check',sql`${t.status} IN ('pending','processing','validated','failed','cancelled','expired','refunded')`)]);
export const paymentProviderEvents=pgTable('payment_provider_events',{
  id:uuid().defaultRandom().primaryKey(),provider:text().notNull(),eventKey:text('event_key').notNull(),transactionId:uuid('transaction_id').references(()=>billingTransactions.id,{onDelete:'restrict'}),payloadSha256:char('payload_sha256',{length:64}).notNull(),outcome:text().notNull(),errorCode:text('error_code'),receivedAt:timestamp('received_at',{withTimezone:true}).notNull().defaultNow(),
},t=>[unique('payment_provider_events_provider_event_key_key').on(t.provider,t.eventKey),index('payment_provider_events_transaction_idx').on(t.transactionId,t.receivedAt)]);
export const paymentInvoices=pgTable('payment_invoices',{
  id:uuid().defaultRandom().primaryKey(),transactionId:uuid('transaction_id').notNull().references(()=>billingTransactions.id,{onDelete:'restrict'}).unique(),userId:uuid('user_id').notNull().references(()=>users.id,{onDelete:'cascade'}),invoiceNumber:text('invoice_number').notNull().unique(),status:text().notNull(),amount:numeric({precision:12,scale:2}).notNull(),currency:char({length:3}).notNull(),issuedAt:timestamp('issued_at',{withTimezone:true}).notNull().defaultNow(),voidedAt:timestamp('voided_at',{withTimezone:true}),createdAt:timestamp('created_at',{withTimezone:true}).notNull().defaultNow(),
});
export const paymentAuditEvents=pgTable('payment_audit_events',{
  id:bigint('id',{mode:'number'}).primaryKey().generatedAlwaysAsIdentity(),transactionId:uuid('transaction_id').references(()=>billingTransactions.id,{onDelete:'set null'}),actorId:uuid('actor_id').references(()=>users.id,{onDelete:'set null'}),eventType:text('event_type').notNull(),metadata:jsonb().notNull().default({}),createdAt:timestamp('created_at',{withTimezone:true}).notNull().defaultNow(),
},t=>[index('payment_audit_transaction_idx').on(t.transactionId,t.createdAt)]);
export const documentScanJobs=pgTable('document_scan_jobs',{
  id:uuid().defaultRandom().primaryKey(),documentId:uuid('document_id').notNull().references(()=>studentDocuments.id,{onDelete:'cascade'}),userId:uuid('user_id').notNull().references(()=>users.id,{onDelete:'cascade'}),documentSha256:char('document_sha256',{length:64}).notNull(),status:text().notNull().default('pending'),attemptCount:integer('attempt_count').notNull().default(0),nextAttemptAt:timestamp('next_attempt_at',{withTimezone:true}).notNull().defaultNow(),leaseStartedAt:timestamp('lease_started_at',{withTimezone:true}),scanner:text(),scannerSignature:text('scanner_signature'),errorCode:text('error_code'),completedAt:timestamp('completed_at',{withTimezone:true}),createdAt:timestamp('created_at',{withTimezone:true}).notNull().defaultNow(),updatedAt:timestamp('updated_at',{withTimezone:true}).notNull().defaultNow(),
},t=>[unique('document_scan_jobs_document_id_document_sha256_key').on(t.documentId,t.documentSha256),index('document_scan_jobs_queue_idx').on(t.nextAttemptAt,t.createdAt).where(sql`${t.status} IN ('pending','error')`),index('document_scan_jobs_lease_idx').on(t.leaseStartedAt).where(sql`${t.status}='running'`),check('document_scan_jobs_status_check',sql`${t.status} IN ('pending','running','clean','infected','error','not_configured')`)]);
export const documentScanEvents=pgTable('document_scan_events',{
  id:bigint('id',{mode:'number'}).primaryKey().generatedAlwaysAsIdentity(),jobId:uuid('job_id').notNull().references(()=>documentScanJobs.id,{onDelete:'cascade'}),actorId:uuid('actor_id').references(()=>users.id,{onDelete:'set null'}),eventType:text('event_type').notNull(),metadata:jsonb().notNull().default({}),createdAt:timestamp('created_at',{withTimezone:true}).notNull().defaultNow(),
},t=>[index('document_scan_events_history_idx').on(t.jobId,t.id)]);
export const documentObjectDeletionJobs=pgTable('document_object_deletion_jobs',{
  id:uuid().defaultRandom().primaryKey(),userId:uuid('user_id').references(()=>users.id,{onDelete:'set null'}),objectKey:text('object_key').notNull().unique(),status:text().notNull().default('pending'),attemptCount:integer('attempt_count').notNull().default(0),nextAttemptAt:timestamp('next_attempt_at',{withTimezone:true}).notNull().defaultNow(),leaseStartedAt:timestamp('lease_started_at',{withTimezone:true}),errorCode:text('error_code'),completedAt:timestamp('completed_at',{withTimezone:true}),createdAt:timestamp('created_at',{withTimezone:true}).notNull().defaultNow(),updatedAt:timestamp('updated_at',{withTimezone:true}).notNull().defaultNow(),
},t=>[index('document_object_deletion_queue_idx').on(t.nextAttemptAt,t.createdAt).where(sql`${t.status} IN ('pending','error')`)]);
export const studentDocumentVersions=pgTable('student_document_versions',{
  id:uuid().defaultRandom().primaryKey(),documentId:uuid('document_id').notNull().references(()=>studentDocuments.id,{onDelete:'cascade'}),userId:uuid('user_id').notNull().references(()=>users.id,{onDelete:'cascade'}),fileName:text('file_name').notNull(),mimeType:text('mime_type').notNull(),sizeBytes:integer('size_bytes').notNull(),sha256:text().notNull(),storageProvider:text('storage_provider').notNull().default('postgres'),objectKey:text('object_key'),createdAt:timestamp('created_at',{withTimezone:true}).notNull().defaultNow(),
});
export const documentExtractionRevisions=pgTable('document_extraction_revisions',{
  id:uuid().defaultRandom().primaryKey(),extractionId:uuid('extraction_id').notNull(),userId:uuid('user_id').notNull().references(()=>users.id,{onDelete:'cascade'}),revisionNumber:integer('revision_number').notNull(),fields:jsonb().notNull(),fieldsSha256:char('fields_sha256',{length:64}).notNull(),reviewStatus:text('review_status').notNull(),createdAt:timestamp('created_at',{withTimezone:true}).notNull().defaultNow(),
},t=>[unique('document_extraction_revisions_extraction_id_revision_number_key').on(t.extractionId,t.revisionNumber),index('document_extraction_revisions_owner_idx').on(t.userId,t.extractionId,t.revisionNumber)]);
export const dataRetentionPolicies=pgTable('data_retention_policies',{
  policyKey:text('policy_key').primaryKey(),dataClassification:text('data_classification').notNull(),retentionDays:integer('retention_days'),enabled:boolean().notNull().default(false),legalBasisReference:text('legal_basis_reference'),approvedBy:uuid('approved_by').references(()=>users.id,{onDelete:'set null'}),approvedAt:timestamp('approved_at',{withTimezone:true}),createdBy:uuid('created_by').references(()=>users.id,{onDelete:'set null'}),updatedAt:timestamp('updated_at',{withTimezone:true}).notNull().defaultNow(),
});
export const dataRetentionHolds=pgTable('data_retention_holds',{
  id:uuid().defaultRandom().primaryKey(),subjectType:text('subject_type').notNull(),subjectId:uuid('subject_id').notNull(),scope:text().notNull(),reasonReference:text('reason_reference').notNull(),createdBy:uuid('created_by').references(()=>users.id,{onDelete:'set null'}),releasedBy:uuid('released_by').references(()=>users.id,{onDelete:'set null'}),createdAt:timestamp('created_at',{withTimezone:true}).notNull().defaultNow(),releasedAt:timestamp('released_at',{withTimezone:true}),
},t=>[index('data_retention_holds_subject_idx').on(t.subjectType,t.subjectId).where(sql`${t.releasedAt} IS NULL`)]);
export const dataRetentionAuditEvents=pgTable('data_retention_audit_events',{
  id:bigint('id',{mode:'number'}).primaryKey().generatedAlwaysAsIdentity(),actorId:uuid('actor_id').references(()=>users.id,{onDelete:'set null'}),policyKey:text('policy_key').references(()=>dataRetentionPolicies.policyKey,{onDelete:'set null'}),eventType:text('event_type').notNull(),metadata:jsonb().notNull().default({}),createdAt:timestamp('created_at',{withTimezone:true}).notNull().defaultNow(),
},t=>[index('data_retention_audit_history_idx').on(t.createdAt)]);
export const dataDeletionEvidence=pgTable('data_deletion_evidence',{
  id:uuid().defaultRandom().primaryKey(),subjectType:text('subject_type').notNull(),subjectIdHash:char('subject_id_hash',{length:64}).notNull(),scope:text().notNull(),evidence:jsonb().notNull().default({}),actorId:uuid('actor_id').references(()=>users.id,{onDelete:'set null'}),completedAt:timestamp('completed_at',{withTimezone:true}).notNull().defaultNow(),
},t=>[index('data_deletion_evidence_completed_idx').on(t.completedAt)]);

// Explicitly separate from the verified universities/programmes/scholarships
// tables. Prepared source-listed rows are never Copilot evidence or approvals.
export const sourceListedDiscoveryReleases=pgTable('source_listed_discovery_releases',{
  id:uuid().defaultRandom().primaryKey(),releaseKey:text('release_key').notNull().unique(),manifestSha256:char('manifest_sha256',{length:64}).notNull(),contentSha256:char('content_sha256',{length:64}).notNull(),state:text().notNull().default('prepared'),manifest:jsonb().notNull(),counts:jsonb().notNull(),recordCount:integer('record_count').notNull(),preparedAt:timestamp('prepared_at',{withTimezone:true}).notNull().defaultNow(),preparedBy:uuid('prepared_by').references(()=>users.id,{onDelete:'set null'}),publishedAt:timestamp('published_at',{withTimezone:true}),publishedBy:uuid('published_by').references(()=>users.id,{onDelete:'restrict'}),withdrawnAt:timestamp('withdrawn_at',{withTimezone:true}),
},t=>[check('source_listed_discovery_releases_state_check',sql`${t.state} IN ('prepared','published','withdrawn')`),index('source_listed_discovery_releases_prepared_idx').on(t.preparedAt)]);
export const sourceListedDiscoveryRecords=pgTable('source_listed_discovery_records',{
  id:uuid().defaultRandom().primaryKey(),releaseId:uuid('release_id').notNull().references(()=>sourceListedDiscoveryReleases.id,{onDelete:'restrict'}),recordKey:text('record_key').notNull(),entityType:text('entity_type').notNull(),displayName:text('display_name').notNull(),countryCode:char('country_code',{length:2}),institutionName:text('institution_name'),degreeLevel:text('degree_level'),subject:text(),city:text(),region:text(),sourceUrl:text('source_url').notNull(),sourcePublisher:text('source_publisher').notNull(),sourceRetrievedAt:date('source_retrieved_at').notNull(),sourceSha256:char('source_sha256',{length:64}).notNull(),relatedUniversityId:uuid('related_university_id'),sourceListed:boolean('source_listed').notNull().default(true),independentlyVerified:boolean('independently_verified').notNull().default(false),importedAt:timestamp('imported_at',{withTimezone:true}).notNull().defaultNow(),
},t=>[unique('source_listed_discovery_records_release_id_entity_type_record_key_key').on(t.releaseId,t.entityType,t.recordKey),unique('source_listed_discovery_records_release_id_id_key').on(t.releaseId,t.id),check('source_listed_discovery_records_entity_type_check',sql`${t.entityType} IN ('university','programme','scholarship')`),check('source_listed_discovery_records_source_listed_check',sql`${t.sourceListed} AND NOT ${t.independentlyVerified}`),index('source_listed_discovery_records_public_search_idx').on(t.releaseId,t.entityType,sql`lower(${t.displayName})`),index('source_listed_discovery_records_country_idx').on(t.releaseId,t.countryCode,t.entityType)]);

export const calendarOAuthStates=pgTable('calendar_oauth_states',{
  stateHash:text('state_hash').primaryKey(),userId:uuid('user_id').notNull().references(()=>users.id,{onDelete:'cascade'}),sessionId:uuid('session_id').notNull().references(()=>sessions.id,{onDelete:'cascade'}),provider:text().notNull(),codeVerifierCiphertext:text('code_verifier_ciphertext').notNull(),expiresAt:timestamp('expires_at',{withTimezone:true}).notNull(),consumedAt:timestamp('consumed_at',{withTimezone:true}),createdAt:timestamp('created_at',{withTimezone:true}).notNull().defaultNow(),
},t=>[index('calendar_oauth_states_expiry_idx').on(t.expiresAt)]);
export const calendarConnections=pgTable('calendar_connections',{
  userId:uuid('user_id').notNull().references(()=>users.id,{onDelete:'cascade'}),provider:text().notNull(),tokenCiphertext:text('token_ciphertext').notNull(),grantedScopes:text('granted_scopes').array().notNull().default([]),tokenExpiresAt:timestamp('token_expires_at',{withTimezone:true}).notNull(),connectedAt:timestamp('connected_at',{withTimezone:true}).notNull().defaultNow(),updatedAt:timestamp('updated_at',{withTimezone:true}).notNull().defaultNow(),
},t=>[primaryKey({columns:[t.userId,t.provider]})]);
export const calendarTaskEventLinks=pgTable('calendar_task_event_links',{
  userId:uuid('user_id').notNull(),provider:text().notNull(),taskId:uuid('task_id').notNull(),externalEventId:text('external_event_id').notNull(),syncedAt:timestamp('synced_at',{withTimezone:true}).notNull().defaultNow(),
},t=>[primaryKey({columns:[t.userId,t.provider,t.taskId]}),foreignKey({columns:[t.taskId,t.userId],foreignColumns:[pathfinderTasks.id,pathfinderTasks.userId]}).onDelete('cascade'),index('calendar_task_event_links_owner_idx').on(t.userId,t.provider)]);
