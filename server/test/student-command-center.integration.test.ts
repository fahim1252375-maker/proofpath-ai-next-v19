import 'dotenv/config';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { closeDatabase, pool } from '../db/index.js';

const app = createApp();
const stamp = Date.now();
const password = 'Disposable-command-center-test-Password-74';
const firstEmail = `dashboard-owner-${stamp}@proofpath.invalid`;
const secondEmail = `dashboard-other-${stamp}@proofpath.invalid`;
const first = request.agent(app);
const second = request.agent(app);
let firstUserId = '';
let secondUserId = '';
let publishedOpportunityId = '';
let draftOpportunityId = '';
let universityId = '';
let publishedUniversityId = '';
let publishedProgramId = '';
let scholarshipId = '';

async function csrf(agent: typeof first) {
  const response = await agent.get('/api/auth/csrf');
  expect(response.status).toBe(200);
  return String(response.body.csrfToken);
}
async function register(agent: typeof first, email: string) {
  const token = await csrf(agent);
  const created = await agent.post('/api/auth/register').set('x-csrf-token', token)
    .send({ email, password, termsAccepted: true });
  expect(created.status, JSON.stringify(created.body)).toBe(201);
  return String(created.body.user.id);
}

beforeAll(async () => {
  await pool.query('SELECT 1');
  firstUserId = await register(first, firstEmail);
  secondUserId = await register(second, secondEmail);

  await pool.query("UPDATE student_profiles SET display_name='Synthetic Dashboard Student',country_code='BD',education_level='Undergraduate',graduation_year=2028 WHERE user_id=$1", [firstUserId]);
  const published = await pool.query("INSERT INTO opportunities(title,summary,category,country_code,status,verification_status,deadline) VALUES($1,'Synthetic local fixture','Scholarships','GB','published','reviewed',current_date+50) RETURNING id", [`PP_TEST dashboard ${stamp} published`]);
  publishedOpportunityId = String(published.rows[0].id);
  const draft = await pool.query("INSERT INTO opportunities(title,summary,category,country_code,status,verification_status) VALUES($1,'Synthetic local fixture','Scholarships','GB','draft','unverified') RETURNING id", [`PP_TEST dashboard ${stamp} draft`]);
  draftOpportunityId = String(draft.rows[0].id);
  await pool.query('INSERT INTO saved_opportunities(user_id,opportunity_id) VALUES($1,$2),($1,$3)', [firstUserId, publishedOpportunityId, draftOpportunityId]);

  const university = await pool.query("INSERT INTO universities(official_name,country_code,status,verification_status) VALUES($1,'GB','in_review','unverified') RETURNING id", [`PP_TEST dashboard ${stamp} university`]);
  universityId = String(university.rows[0].id);
  const program = await pool.query("INSERT INTO academic_programs(university_id,official_title,degree_level,subject,status,verification_status) VALUES($1,'Synthetic unpublished programme','Bachelor','Computer Science','in_review','unverified') RETURNING id", [universityId]);
  await pool.query('INSERT INTO pathfinder_recommendations(user_id,program_id) VALUES($1,$2)', [firstUserId, program.rows[0].id]);

  const verifiedUniversity = await pool.query("INSERT INTO universities(official_name,country_code,status,verification_status) VALUES($1,'FI','in_review','unverified') RETURNING id", [`PP_TEST dashboard ${stamp} verified university`]);
  publishedUniversityId = String(verifiedUniversity.rows[0].id);
  const universitySource = await pool.query("INSERT INTO university_sources(university_id,url,title,source_type,freshness_status,checked_at,source_use_classification) VALUES($1,'https://example.invalid/dashboard-university','Synthetic official university evidence','official','officially_verified',now(),'permitted') RETURNING id", [publishedUniversityId]);
  for (const [field, value] of [['official_name', `PP_TEST dashboard ${stamp} verified university`], ['country_code', 'FI'], ['recognition_status', 'Synthetic integration evidence only']]) {
    await pool.query("INSERT INTO education_field_evidence(university_id,source_id,field_name,field_value,verification_status,checked_at) VALUES($1,$2,$3,$4,'officially_verified',now())", [publishedUniversityId, universitySource.rows[0].id, field, value]);
  }
  await pool.query("UPDATE universities SET status='published',verification_status='officially_verified',published_at=now() WHERE id=$1", [publishedUniversityId]);
  const verifiedProgram = await pool.query("INSERT INTO academic_programs(university_id,official_title,degree_level,subject,entry_year,application_url,status,verification_status) VALUES($1,'Synthetic published Bachelor programme','Bachelor','Computer Science',2028,'https://example.invalid/apply','in_review','unverified') RETURNING id", [publishedUniversityId]);
  publishedProgramId = String(verifiedProgram.rows[0].id);
  const programSource = await pool.query("INSERT INTO university_sources(program_id,url,title,source_type,freshness_status,checked_at,source_use_classification) VALUES($1,'https://example.invalid/dashboard-program','Synthetic official programme evidence','official','officially_verified',now(),'permitted') RETURNING id", [publishedProgramId]);
  for (const [field, value] of [['official_title', 'Synthetic published Bachelor programme'], ['degree_level', 'Bachelor'], ['requirements', 'Synthetic test fixture requirement'], ['application_url', 'https://example.invalid/apply'], ['applicant_country_eligibility', 'Synthetic fixture only']]) {
    await pool.query("INSERT INTO education_field_evidence(program_id,source_id,field_name,field_value,entry_year,verification_status,checked_at) VALUES($1,$2,$3,$4,2028,'officially_verified',now())", [publishedProgramId, programSource.rows[0].id, field, value]);
  }
  await pool.query("UPDATE academic_programs SET status='published',verification_status='officially_verified',published_at=now() WHERE id=$1", [publishedProgramId]);

  const scholarship = await pool.query("INSERT INTO scholarships(title,organization,country_code,degree_level,status,verification_status) VALUES($1,'Synthetic provider','GB','Bachelor','in_review','unverified') RETURNING id", [`PP_TEST dashboard ${stamp} scholarship`]);
  scholarshipId = String(scholarship.rows[0].id);
  await pool.query('INSERT INTO student_scholarship_shortlist(user_id,scholarship_id) VALUES($1,$2)', [firstUserId, scholarshipId]);

  const application = await pool.query("INSERT INTO applications(user_id,opportunity_id,status,programme_name,country_code,application_deadline) VALUES($1,$2,'conditional_offer','Synthetic application plan','GB',current_date+45) RETURNING id", [firstUserId, publishedOpportunityId]);
  await pool.query(`INSERT INTO application_tasks(user_id,application_id,title,due_at) VALUES
    ($1,$2,'Synthetic overdue task',now()-interval '2 days'),
    ($1,$2,'Synthetic upcoming task',now()+interval '3 days'),
    ($1,$2,'Synthetic undated task',NULL),
    ($1,$2,'Synthetic completed task',now()-interval '4 days')`, [firstUserId, application.rows[0].id]);
  await pool.query("UPDATE application_tasks SET completed_at=now() WHERE user_id=$1 AND title='Synthetic completed task'", [firstUserId]);

  const document = await pool.query("INSERT INTO student_documents(user_id,file_name,category,mime_type,size_bytes,sha256,content,expires_at) VALUES($1,'synthetic-private.txt','transcript','text/plain',20,repeat('a',64),convert_to('private test content','UTF8'),current_date+20) RETURNING id", [firstUserId]);
  await pool.query("INSERT INTO document_extractions(document_id,user_id,status,fields) VALUES($1,$2,'needs_confirmation','{}'::jsonb)", [document.rows[0].id, firstUserId]);
  await pool.query('INSERT INTO application_documents(application_id,document_id,user_id,required,submitted) VALUES($1,$2,$3,true,false)', [application.rows[0].id, document.rows[0].id, firstUserId]);

  await pool.query("INSERT INTO pathfinder_preferences(user_id,degree_level,subject,preferred_countries,entry_year,current_step) VALUES($1,'Bachelor','Computer Science','[\"GB\"]'::jsonb,2028,'readiness')", [firstUserId]);
  await pool.query("INSERT INTO pathfinder_milestones(user_id,title,module_path,sort_order,status) VALUES($1,'Synthetic completed milestone','/app/pathfinder',1,'completed'),($1,'Synthetic next milestone','/app/pathfinder',2,'in_progress')", [firstUserId]);
  await pool.query("INSERT INTO study_budgets(user_id,title,target_country,entry_year,currency) VALUES($1,'Synthetic personal budget','GB',2028,'GBP')", [firstUserId]);
  await pool.query("INSERT INTO notifications(user_id,title,body,read_at) VALUES($1,'Synthetic unread alert','Private body',NULL),($1,'Synthetic read alert','Private body',now())", [firstUserId]);
});

afterAll(async () => {
  if (firstUserId || secondUserId) await pool.query('DELETE FROM users WHERE id=ANY($1::uuid[])', [[firstUserId, secondUserId].filter(Boolean)]);
  if (publishedOpportunityId || draftOpportunityId) await pool.query('DELETE FROM opportunities WHERE id=ANY($1::uuid[])', [[publishedOpportunityId, draftOpportunityId].filter(Boolean)]);
  if (universityId || publishedUniversityId) await pool.query('DELETE FROM universities WHERE id=ANY($1::uuid[])', [[universityId, publishedUniversityId].filter(Boolean)]);
  if (scholarshipId) await pool.query('DELETE FROM scholarships WHERE id=$1', [scholarshipId]);
  await closeDatabase();
});

describe('student command center dashboard', () => {
  it('requires authentication, summarizes only the account owner, and filters unpublished saved catalogue records', async () => {
    expect((await request(app).get('/api/profiles/dashboard')).status).toBe(401);
    expect((await request(app).get('/api/education/shortlist')).status).toBe(401);
    const firstCsrf = await csrf(first);
    expect((await first.put(`/api/education/universities/${publishedUniversityId}/shortlist`).send({})).status).toBe(403);
    expect((await first.put(`/api/education/universities/${universityId}/shortlist`).set('x-csrf-token', firstCsrf).send({})).status).toBe(404);
    expect((await first.put(`/api/education/universities/${publishedUniversityId}/shortlist`).set('x-csrf-token', firstCsrf).send({})).body).toMatchObject({ saved: true, created: true });
    expect((await first.put(`/api/education/universities/${publishedUniversityId}/shortlist`).set('x-csrf-token', firstCsrf).send({})).body).toMatchObject({ saved: true, created: false });
    expect((await first.put(`/api/education/programs/${publishedProgramId}/shortlist`).set('x-csrf-token', firstCsrf).send({})).body).toMatchObject({ saved: true, created: true });
    const otherCsrf = await csrf(second);
    expect((await second.delete(`/api/education/universities/${publishedUniversityId}/shortlist`).set('x-csrf-token', otherCsrf).send({})).status).toBe(204);
    const ownerShortlist = await first.get('/api/education/shortlist');
    expect(ownerShortlist.body.universities).toEqual([publishedUniversityId]);
    expect(ownerShortlist.body.programs).toEqual([publishedProgramId]);

    const own = await first.get('/api/profiles/dashboard');
    expect(own.status, JSON.stringify(own.body)).toBe(200);
    expect(own.body.profile).toMatchObject({ display_name: 'Synthetic Dashboard Student', country_code: 'BD', education_level: 'Undergraduate', graduation_year: 2028 });
    expect(own.body.saved).toEqual({ opportunities: 1, universities: 1, programmes: 1, scholarships: 0, total: 3 });
    expect(own.body.applications).toMatchObject({ total: 1, active: 1, submitted: 0, offers: 1 });
    expect(own.body.recentApplications[0]).toMatchObject({ title: 'Synthetic application plan', status: 'conditional_offer' });
    expect(own.body.applicationDeadlines).toHaveLength(1);
    expect(own.body.tasks).toMatchObject({ open: 3, overdue: 1, upcoming: 1, undated: 1, completed: 1 });
    expect(own.body.overdueTasks[0].title).toBe('Synthetic overdue task');
    expect(own.body.pathfinder).toMatchObject({ preferences: { current_step: 'readiness' }, milestones: { total: 2, completed: 1, in_progress: 1 }, nextMilestones: [{ title: 'Synthetic next milestone' }] });
    expect(own.body.documents).toMatchObject({ active: 1, expiring_soon: 1, awaiting_confirmation: 1, required: 1, required_submitted: 0 });
    expect(own.body.budget).toMatchObject({ count: 1, latest: { title: 'Synthetic personal budget', currency: 'GBP' } });
    expect(own.body.notifications).toMatchObject({ unread: 1, total: 2 });
    expect(JSON.stringify(own.body)).not.toContain('synthetic-private.txt');
    expect(JSON.stringify(own.body)).not.toContain('Private body');

    const other = await second.get('/api/profiles/dashboard');
    expect(other.status, JSON.stringify(other.body)).toBe(200);
    expect(other.body).toMatchObject({ savedCount: 0, applicationCount: 0, saved: { universities: 0, programmes: 0 }, applications: { total: 0 }, tasks: { open: 0 }, documents: { active: 0 }, budget: { count: 0 }, notifications: { unread: 0, total: 0 } });
    expect((await second.get('/api/education/shortlist')).body).toEqual({ universities: [], programs: [] });
    expect(other.body.upcomingTasks).toEqual([]);
    expect(other.body.recentApplications).toEqual([]);
    expect(JSON.stringify(other.body)).not.toContain('Synthetic Dashboard Student');
  });
});
