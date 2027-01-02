module.exports = {
  name: '024_public_forms',
  sql: `
    ALTER TABLE av_password_resets ADD COLUMN last_attempt_at timestamptz;
    UPDATE av_password_resets SET last_attempt_at=now() WHERE attempts>0 AND expires>now();

    -- Existing records predate the notice. Leave their consent unknown.
    ALTER TABLE users ADD COLUMN signup_consent_at timestamptz;
    ALTER TABLE enrollment_requests ADD COLUMN consent_at timestamptz,
      ADD COLUMN form_id uuid UNIQUE;
    CREATE TABLE enrollment_limits (
      address_key text PRIMARY KEY,
      started_at timestamptz NOT NULL,
      submissions integer NOT NULL
    );
    CREATE INDEX enrollment_limits_time ON enrollment_limits(started_at);

    UPDATE institutes SET city='Agartala'
      WHERE lower(trim(city))='agratala' AND lower(trim(state))='tripura';
  `,
};
