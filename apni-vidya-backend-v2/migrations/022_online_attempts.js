module.exports = {
  name: '022_online_attempts',
  sql: `
    CREATE TABLE IF NOT EXISTS online_attempts (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      test_id uuid NOT NULL REFERENCES tests(id) ON DELETE CASCADE,
      student_id uuid NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      attempt_number integer NOT NULL CHECK (attempt_number > 0),
      started_at timestamptz NOT NULL,
      deadline timestamptz NOT NULL CHECK (deadline > started_at),
      finished_at timestamptz,
      UNIQUE(test_id, student_id, attempt_number)
    );
  `
};
