module.exports = {
  name: '018_identity',
  sql: `
CREATE SEQUENCE av_user_number MAXVALUE 999999 NO CYCLE;
CREATE SEQUENCE av_institute_number NO CYCLE;
ALTER TABLE users ADD COLUMN public_id varchar(6) UNIQUE CHECK(public_id ~ '^[0-9]{6}$'),
 ADD COLUMN verified_email text;
ALTER TABLE institutes ADD COLUMN institute_code text UNIQUE CHECK(institute_code ~ '^AVB[0-9]+$');
CREATE FUNCTION av_next_id() RETURNS text LANGUAGE plpgsql AS $$
BEGIN
 RETURN lpad(nextval('av_user_number')::text,6,'0');
EXCEPTION WHEN sequence_generator_limit_exceeded THEN
 RAISE EXCEPTION 'Six-digit user ID namespace exhausted' USING ERRCODE='54000';
END $$;
CREATE FUNCTION av_next_code() RETURNS text LANGUAGE sql AS $$
 SELECT 'AVB'||lpad(n,greatest(3,length(n)),'0') FROM (SELECT nextval('av_institute_number')::text n) s
$$;
UPDATE users SET public_id=av_next_id() WHERE public_id IS NULL;
UPDATE institutes SET institute_code=av_next_code() WHERE institute_code IS NULL;
ALTER TABLE users ALTER COLUMN public_id SET NOT NULL;
ALTER TABLE institutes ALTER COLUMN institute_code SET NOT NULL;
CREATE FUNCTION av_identity() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_TABLE_NAME='users' THEN
  IF TG_OP='INSERT' THEN NEW.public_id:=av_next_id();
  ELSE
   IF NEW.public_id IS DISTINCT FROM OLD.public_id THEN RAISE EXCEPTION 'Permanent user ID'; END IF;
   IF NEW.email IS DISTINCT FROM OLD.email THEN NEW.verified_email:=NULL; END IF;
  END IF;
 ELSE
  IF TG_OP='INSERT' THEN NEW.institute_code:=av_next_code();
  ELSIF NEW.institute_code IS DISTINCT FROM OLD.institute_code THEN RAISE EXCEPTION 'Permanent institute code'; END IF;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER av_user_identity BEFORE INSERT OR UPDATE ON users FOR EACH ROW EXECUTE FUNCTION av_identity();
CREATE TRIGGER av_institute_identity BEFORE INSERT OR UPDATE ON institutes FOR EACH ROW EXECUTE FUNCTION av_identity();
CREATE TABLE av_login_codes(user_id uuid PRIMARY KEY REFERENCES users ON DELETE CASCADE,
 institute_id uuid REFERENCES institutes ON DELETE CASCADE,email text NOT NULL,
 digest text NOT NULL,expires timestamptz NOT NULL, attempts int DEFAULT 0);
`,
};
