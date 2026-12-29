module.exports = {
  name: '023_email_recovery',
  sql: `
    ALTER TABLE users ADD COLUMN session_version integer NOT NULL DEFAULT 0;
    ALTER TABLE av_login_codes ADD COLUMN purpose text NOT NULL DEFAULT 'login'
      CHECK (purpose IN ('login','verify'));
    CREATE TABLE av_password_resets (
      user_id uuid PRIMARY KEY REFERENCES users ON DELETE CASCADE,
      email text NOT NULL,
      digest text NOT NULL,
      expires timestamptz NOT NULL,
      attempts integer NOT NULL DEFAULT 0
    );

    -- Also covers temporary passwords issued by an administrator.
    CREATE FUNCTION av_revoke_credentials() RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN
      IF NEW.password_hash IS DISTINCT FROM OLD.password_hash
         OR NEW.email IS DISTINCT FROM OLD.email
         OR NEW.is_active IS DISTINCT FROM OLD.is_active THEN
        NEW.session_version := OLD.session_version + 1;
        DELETE FROM av_password_resets WHERE user_id = OLD.id;
        DELETE FROM av_login_codes WHERE user_id = OLD.id;
      END IF;
      RETURN NEW;
    END $$;
    CREATE TRIGGER av_credentials BEFORE UPDATE OF password_hash, email, is_active ON users
      FOR EACH ROW EXECUTE FUNCTION av_revoke_credentials();
  `,
};
