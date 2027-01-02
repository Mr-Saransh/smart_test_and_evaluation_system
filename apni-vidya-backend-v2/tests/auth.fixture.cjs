const { PGlite } = require('@electric-sql/pglite');
const bcrypt = require('bcryptjs');

// Always isolate the HTTP server from the developer's database and SMTP credentials.
module.exports = async function fixture() {
  process.env.NODE_ENV = 'test';
  process.env.DATABASE_URL = 'postgres://localhost:1/unused';
  process.env.JWT_SECRET = require('node:crypto').randomBytes(32).toString('hex');
  process.env.SMTP_USER = 'test@example.org';
  const pg = new PGlite();
  const db = require('../src/config/db');
  db.query = async (sql, args) => {
    const result = await pg.query(sql, args);
    return { ...result, rowCount: result.affectedRows || result.rows.length };
  };
  const client = {
    query: (sql, args) => args || sql.startsWith('SELECT') ? db.query(sql, args) : pg.exec(sql),
    release() {},
  };
  db.getClient = async () => client;
  const { migrate, migrations, authMigrations } = require('../migrations/migrate');
  await migrate(client, migrations.slice(0, 17));
  const hash = await bcrypt.hash('FixturePass1!', 4);
  await db.query(`INSERT INTO users (full_name,role,email,phone,password_hash) VALUES
    ('Admin','super_admin','admin@apnividya.com','9000000001',$1),
    ('Existing','institute_admin','existing@example.org','9000000002',$1)`, [hash]);
  await db.query(`INSERT INTO institutes (admin_id,name,enrollment_slug)
    SELECT id,'Existing','existing' FROM users WHERE role='institute_admin'`);
  await db.query("UPDATE institutes SET city='Agratala',state='Tripura'");
  const upgraded = await migrate(client, authMigrations);
  const mail = { messages: [], enabled: true, fail: false, async sendMail(message) {
    if (this.fail) throw Error('SMTP offline');
    this.messages.push(message);
  } };
  require('../src/services/email').getTransporter = () => mail.enabled ? mail : null;
  const app = require('../src/server');
  return { app, mail, db, upgraded, repeat: () => migrate(client, authMigrations),
    finish: () => migrate(client), close: async () => { await pg.close(); await db.pool.end(); } };
};
