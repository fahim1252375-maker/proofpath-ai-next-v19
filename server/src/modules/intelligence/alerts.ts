import { pool } from '../../../db/index.js';

const DAY_MS = 86_400_000;

/** Create private, idempotent in-app alerts for one user in one transaction. */
export async function generateUserAlerts(userId: string, now = new Date()): Promise<number> {
  const client = await pool.connect();
  let created = 0;
  try {
    await client.query('BEGIN');
    const prefs = await client.query('SELECT reminder_days,deadline_alerts,scholarship_alerts,cycle_reopening_alerts,eligibility_change_alerts,source_freshness_alerts FROM user_preferences WHERE user_id=$1', [userId]);
    const settings = prefs.rows[0] ?? { reminder_days: [30, 14, 7, 3, 1], deadline_alerts: true, scholarship_alerts: true, cycle_reopening_alerts: true, eligibility_change_alerts: true, source_freshness_alerts: true };
    const reminderDays = Array.isArray(settings.reminder_days) ? settings.reminder_days.map(Number) : [30, 14, 7, 3, 1];
    const addNotification = async (title: string, body: string, key: string) => {
      const result = await client.query('INSERT INTO notifications(user_id,title,body,notification_key) VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING RETURNING id', [userId, title, body, key]);
      created += result.rowCount ?? 0;
    };

    if (settings.deadline_alerts) {
      const tasks = await client.query('SELECT id,title,due_at FROM application_tasks WHERE user_id=$1 AND archived_at IS NULL AND completed_at IS NULL AND due_at IS NOT NULL AND due_at::date BETWEEN current_date AND current_date + 365', [userId]);
      for (const task of tasks.rows) {
        const days = Math.ceil((new Date(task.due_at).getTime() - now.getTime()) / DAY_MS);
        if (!reminderDays.includes(days)) continue;
        const result = await client.query("INSERT INTO notifications(user_id,title,body,notification_key) VALUES($1,'Deadline reminder',$2,$3) ON CONFLICT DO NOTHING RETURNING id", [userId, `${task.title} is due in ${days} day${days === 1 ? '' : 's'}.`, `deadline:${task.id}:${days}`]);
        created += result.rowCount ?? 0;
      }
      const applicationDeadlines = await client.query(
        `SELECT a.id,coalesce(nullif(a.programme_name,''),o.title) AS title,
                coalesce(a.application_deadline,o.deadline) AS due_date,
                (coalesce(a.application_deadline,o.deadline)-current_date)::int AS days_until
           FROM applications a JOIN opportunities o ON o.id=a.opportunity_id
          WHERE a.user_id=$1 AND a.status NOT IN ('withdrawn','rejected','decided')
            AND coalesce(a.application_deadline,o.deadline) BETWEEN current_date AND current_date+365`,
        [userId],
      );
      for (const application of applicationDeadlines.rows) {
        const days = Number(application.days_until);
        if (!reminderDays.includes(days)) continue;
        const dueDate = application.due_date instanceof Date ? application.due_date.toISOString().slice(0, 10) : String(application.due_date).slice(0, 10);
        await addNotification('Application deadline reminder', `${application.title} has a saved application deadline in ${days} day${days === 1 ? '' : 's'} (${dueDate}). Recheck the official programme source.`, `application:deadline:${application.id}:${dueDate}:${days}`);
      }
      const depositDeadlines = await client.query(
        `SELECT a.id,coalesce(nullif(a.programme_name,''),o.title) AS title,a.deposit_due_date,
                (a.deposit_due_date-current_date)::int AS days_until
           FROM applications a JOIN opportunities o ON o.id=a.opportunity_id
          WHERE a.user_id=$1 AND a.deposit_status='pending' AND a.deposit_due_date BETWEEN current_date AND current_date+365`,
        [userId],
      );
      for (const deposit of depositDeadlines.rows) {
        const days = Number(deposit.days_until);
        if (!reminderDays.includes(days)) continue;
        const dueDate = deposit.deposit_due_date instanceof Date ? deposit.deposit_due_date.toISOString().slice(0, 10) : String(deposit.deposit_due_date).slice(0, 10);
        await addNotification('Student-recorded deposit reminder', `${deposit.title} has a deposit date you recorded in ${days} day${days === 1 ? '' : 's'} (${dueDate}). Check the offer and payment instructions directly with the institution.`, `application:deposit:${deposit.id}:${dueDate}:${days}`);
      }
      const pathfinderTasks = await client.query("SELECT id,title,due_date,(due_date-current_date)::int AS days_until FROM pathfinder_tasks WHERE user_id=$1 AND status NOT IN ('completed','cancelled') AND due_date BETWEEN current_date AND current_date+365", [userId]);
      for (const task of pathfinderTasks.rows) {
        const days = Number(task.days_until);
        if (!reminderDays.includes(days)) continue;
        const dueDate = task.due_date instanceof Date ? task.due_date.toISOString().slice(0, 10) : String(task.due_date).slice(0, 10);
        const result = await client.query("INSERT INTO notifications(user_id,title,body,notification_key) VALUES($1,'Pathfinder task reminder',$2,$3) ON CONFLICT DO NOTHING RETURNING id", [userId, `${task.title} is due in ${days} day${days === 1 ? '' : 's'} (${dueDate}).`, `pathfinder:task:${task.id}:${dueDate}:${days}`]);
        created += result.rowCount ?? 0;
      }
      const departureTasks=await client.query("SELECT id,title,due_date,(due_date-current_date)::int AS days_until FROM student_predeparture_tasks WHERE user_id=$1 AND status NOT IN ('completed','cancelled') AND due_date BETWEEN current_date AND current_date+365",[userId]);
      for(const task of departureTasks.rows){const days=Number(task.days_until);if(!reminderDays.includes(days))continue;const dueDate=task.due_date instanceof Date?task.due_date.toISOString().slice(0,10):String(task.due_date).slice(0,10);await addNotification('Pre-departure reminder',`${task.title} is due in ${days} day${days===1?'':'s'} (${dueDate}). Check your current travel and institution instructions.`,`predeparture:task:${task.id}:${dueDate}:${days}`);}
      const visaCases=await client.query(`SELECT id,destination_country,deadline,(deadline-current_date)::int AS deadline_days,appointment_at,(appointment_at::date-current_date)::int AS appointment_days FROM student_visa_cases WHERE user_id=$1 AND workflow_status NOT IN ('student_reported_decision','closed') AND ((deadline BETWEEN current_date AND current_date+365) OR (appointment_at::date BETWEEN current_date AND current_date+365))`,[userId]);
      for(const visaCase of visaCases.rows){if(visaCase.deadline){const days=Number(visaCase.deadline_days);if(reminderDays.includes(days)){const date=visaCase.deadline instanceof Date?visaCase.deadline.toISOString().slice(0,10):String(visaCase.deadline).slice(0,10);await addNotification('Student-recorded visa deadline',`You recorded a visa-planning date for ${visaCase.destination_country} in ${days} day${days===1?'':'s'} (${date}). Confirm timing and requirements with the official government source.`,`visa:deadline:${visaCase.id}:${date}:${days}`);}}if(visaCase.appointment_at){const days=Number(visaCase.appointment_days);if(reminderDays.includes(days)){const date=new Date(visaCase.appointment_at).toISOString();await addNotification('Student-recorded visa appointment',`You recorded a visa appointment for ${visaCase.destination_country} in ${days} day${days===1?'':'s'}. Confirm the appointment directly with the official provider.`,`visa:appointment:${visaCase.id}:${date}:${days}`);}}}
      const visaItems=await client.query(`SELECT i.id,i.title,i.due_date,(i.due_date-current_date)::int AS days_until,c.destination_country FROM student_visa_checklist_items i JOIN student_visa_cases c ON c.id=i.visa_case_id AND c.user_id=i.user_id WHERE i.user_id=$1 AND i.status NOT IN ('completed','cancelled') AND i.due_date BETWEEN current_date AND current_date+365`,[userId]);
      for(const item of visaItems.rows){const days=Number(item.days_until);if(!reminderDays.includes(days))continue;const date=item.due_date instanceof Date?item.due_date.toISOString().slice(0,10):String(item.due_date).slice(0,10);await addNotification('Visa checklist reminder',`${item.title} for your ${item.destination_country} planning checklist is due in ${days} day${days===1?'':'s'} (${date}). Check the current official source.`,`visa:item:${item.id}:${date}:${days}`);}
    }

    if (settings.scholarship_alerts) {
      const awards = await client.query("SELECT s.id,s.title,s.deadline FROM student_scholarship_shortlist ss JOIN scholarships s ON s.id=ss.scholarship_id WHERE ss.user_id=$1 AND s.status='published' AND s.deadline IS NOT NULL AND s.deadline>=current_date AND s.deadline<=current_date+interval '45 days'", [userId]);
      for (const award of awards.rows) {
        const deadline = award.deadline instanceof Date ? award.deadline.toISOString().slice(0, 10) : String(award.deadline).slice(0, 10);
        const result = await client.query("INSERT INTO notifications(user_id,title,body,notification_key) VALUES($1,'Scholarship deadline approaching',$2,$3) ON CONFLICT DO NOTHING RETURNING id", [userId, `${award.title} has a published deadline of ${deadline}. Recheck the official source before applying.`, `scholarship:${award.id}:${deadline}`]);
        created += result.rowCount ?? 0;
      }
    }

    if (settings.cycle_reopening_alerts) {
      const cycles = await client.query(
        `SELECT DISTINCT e.id,e.event_type,c.cycle_code,c.academic_year,s.title
           FROM scholarship_cycle_open_events e
           JOIN scholarship_cycles c ON c.id=e.cycle_id AND c.source_id=e.source_id
           JOIN scholarship_tracks t ON t.id=c.track_id
           JOIN scholarships s ON s.id=t.scholarship_id
           JOIN scholarship_sources src ON src.id=e.source_id
           JOIN student_scholarship_shortlist saved ON saved.scholarship_id=s.id AND saved.user_id=$1
          WHERE s.status='published' AND c.cycle_status='open' AND c.verification_status='officially_verified'
            AND src.source_type='official' AND src.freshness_status='officially_verified'
            AND src.source_use_classification='permitted' AND src.checked_at>=now()-interval '365 days'
          ORDER BY e.id LIMIT 50`,
        [userId],
      );
      for (const cycle of cycles.rows) {
        const year = cycle.academic_year ? ` (${cycle.academic_year})` : '';
        const label = cycle.event_type === 'reopened' ? 'An official-source update recorded that' : cycle.event_type === 'opened' ? 'An official-source update lists' : 'An official source lists';
        await addNotification('Scholarship application cycle update', `${label} ${cycle.title} cycle ${cycle.cycle_code}${year} as open. Recheck its official source for current dates and requirements.`, `cycle-open:${cycle.id}`);
      }
    }

    if (settings.eligibility_change_alerts) {
      const changes = await client.query(
        `SELECT DISTINCT snap.snapshot_sha256,snap.education_source_id AS source_id,p.id AS record_id,p.official_title AS title,'programme' AS record_type
           FROM student_program_shortlist saved
           JOIN academic_programs p ON p.id=saved.program_id AND p.status='published'
           JOIN universities u ON u.id=p.university_id AND u.status='published'
           JOIN catalogue_eligibility_rules rule ON rule.program_id=p.id AND rule.source_family='education'
           JOIN university_sources src ON src.id=rule.education_source_id AND src.program_id=p.id
           JOIN intelligence_source_snapshots snap ON snap.education_source_id=src.id AND snap.changed_from_previous=true
          WHERE saved.user_id=$1 AND rule.verification_status='officially_verified'
            AND src.source_type='official' AND src.freshness_status='officially_verified' AND src.source_use_classification='permitted'
            AND src.checked_at>=now()-interval '365 days' AND snap.captured_at>=now()-interval '90 days'
         UNION
         SELECT DISTINCT snap.snapshot_sha256,snap.scholarship_source_id AS source_id,s.id AS record_id,s.title,'scholarship' AS record_type
           FROM student_scholarship_shortlist saved
           JOIN scholarships s ON s.id=saved.scholarship_id AND s.status='published'
           JOIN scholarship_tracks t ON t.scholarship_id=s.id
           JOIN catalogue_eligibility_rules rule ON rule.scholarship_track_id=t.id AND rule.source_family='scholarship'
           JOIN scholarship_sources src ON src.id=rule.scholarship_source_id AND src.scholarship_id=s.id
           JOIN intelligence_source_snapshots snap ON snap.scholarship_source_id=src.id AND snap.changed_from_previous=true
          WHERE saved.user_id=$1 AND rule.verification_status='officially_verified'
            AND src.source_type='official' AND src.freshness_status='officially_verified' AND src.source_use_classification='permitted'
            AND src.checked_at>=now()-interval '365 days' AND snap.captured_at>=now()-interval '90 days'
          ORDER BY source_id,snapshot_sha256 LIMIT 50`,
        [userId],
      );
      for (const change of changes.rows) {
        await addNotification('Official eligibility source changed', `The verified official source for your saved ${change.record_type} “${change.title}” changed. Recheck its current eligibility details; this alert does not determine whether you qualify.`, `eligibility-source:${change.source_id}:${change.snapshot_sha256}`);
      }
    }

    if (settings.source_freshness_alerts) {
      const stale = await client.query("SELECT s.id,s.title FROM university_sources s JOIN pathfinder_recommendations r ON r.program_id=s.program_id WHERE r.user_id=$1 AND (s.next_review_at<=now() OR s.freshness_status IN ('official_source_not_recent','unavailable')) LIMIT 20", [userId]);
      for (const source of stale.rows) {
        const result = await client.query("INSERT INTO notifications(user_id,title,body,notification_key) VALUES($1,'Source freshness warning',$2,$3) ON CONFLICT DO NOTHING RETURNING id", [userId, `${source.title} needs a fresh official-source review before you rely on it.`, `freshness:education:${source.id}`]);
        created += result.rowCount ?? 0;
      }
    }
    await client.query('COMMIT');
    return created;
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}
