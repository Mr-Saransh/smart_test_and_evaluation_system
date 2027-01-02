require('dotenv').config();
const db = require('../src/config/db');

const migrations = [
  require('./run.js'),
  require('./002_platform.js'),
  require('./003_timetable.js'),
  require('./004_notifications.js'),
  require('./005_password_resets.js'),
  require('./006_payments.js'),
  require('./007_materials_and_reports.js'),
  require('./008_superadmin_and_tests.js'),
  require('./009_live_classes.js'),
  require('./010_student_admission.js'),
  require('./011_widen_user_phone.js'),
  require('./012_allow_duplicate_phones.js'),
  require('./013_batch_payments.js'),
  require('./014_batch_deferred_capacity.js'),
  require('./015_test_engine_enhancements.js'),
  require('./016_institute_trials_and_subscriptions.js'),
  require('./017_batch_teacher_id.js'),
  require('./018_identity.js'),
  require('./019_omr.js'),
  require('./020_scan_sessions.js'),
  require('./021_batch_faculty.js'),
  require('./022_online_attempts.js'),
  require('./023_email_recovery.js'),
  require('./024_public_forms.js'),
];

const authMigrations = migrations.filter(m => ['018_identity', '023_email_recovery', '024_public_forms'].includes(m.name));

async function migrate(client, selected = migrations) {
  await client.query('BEGIN');
  try {
    await client.query("SET LOCAL lock_timeout = '10s'");
    await client.query('SELECT pg_advisory_xact_lock(7124023)');
    await client.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
      name VARCHAR(255) PRIMARY KEY, applied_at TIMESTAMPTZ DEFAULT now()
    )`);
    const applied = new Set((await client.query('SELECT name FROM schema_migrations')).rows.map(r => r.name));
    if (selected === authMigrations && !applied.has('017_batch_teacher_id')) {
      throw new Error('Apply the base schema through migration 017 before the authentication upgrade.');
    }
    const pending = selected.filter(m => !applied.has(m.name));
    for (const m of pending) {
      await client.query(m.sql);
      await client.query('INSERT INTO schema_migrations (name) VALUES ($1)', [m.name]);
    }
    await client.query('COMMIT');
    return pending.map(m => m.name);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  }
}

async function run() {
  const args = process.argv.slice(2);
  if (args.length && (args.length !== 1 || args[0] !== '--auth-only')) throw new Error('Unknown migration option');
  const client = await db.getClient();
  try {
    const applied = await migrate(client, args.length ? authMigrations : migrations);
    console.log('Migrations applied:', applied.join(', ') || 'none');
  } finally {
    client.release();
  }
}

if (require.main === module) {
  run().catch(err => {
    console.error('Migration failed:', err.message);
    process.exitCode = 1;
  }).finally(() => db.pool.end());
}

module.exports = { migrate, migrations, authMigrations };
