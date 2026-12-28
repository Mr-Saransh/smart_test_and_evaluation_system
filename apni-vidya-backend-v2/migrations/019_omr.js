module.exports = {
  name: '019_omr',
  sql: `
ALTER TABLE tests ADD COLUMN exam_type text NOT NULL DEFAULT 'online' CHECK(exam_type IN ('online','omr')),
 ALTER COLUMN total_marks TYPE numeric;
ALTER TABLE test_submissions ALTER COLUMN score TYPE numeric, ALTER COLUMN max_marks TYPE numeric;
CREATE TABLE omr_exams (
 test_id uuid PRIMARY KEY REFERENCES tests ON DELETE CASCADE,
 stage text NOT NULL DEFAULT 'Draft' CHECK(stage IN ('Draft','Ready','Scanning','Review','Published')),
 exam_date date NOT NULL, penalize_invalid boolean NOT NULL,
 sets text[] NOT NULL, paper jsonb NOT NULL, mapping jsonb, layout jsonb,
 version int NOT NULL DEFAULT 1, revision int NOT NULL DEFAULT 0,
 published_at timestamptz);
CREATE TABLE omr_roster (
 test_id uuid REFERENCES omr_exams ON DELETE CASCADE, student_id uuid REFERENCES students,
 public_id varchar(6) NOT NULL, full_name text NOT NULL, absent boolean DEFAULT false,
 PRIMARY KEY(test_id,student_id), UNIQUE(test_id,public_id));
CREATE INDEX omr_by_student ON omr_roster(student_id);
CREATE TABLE omr_keys (
 test_id uuid REFERENCES omr_exams ON DELETE CASCADE,version int, answers text NOT NULL,
 actor uuid NOT NULL REFERENCES users,reason text NOT NULL, created_at timestamptz DEFAULT now(),
 PRIMARY KEY(test_id,version));
CREATE TABLE omr_scans (
 request_id uuid PRIMARY KEY, test_id uuid,student_id uuid,
 actor uuid NOT NULL REFERENCES users,created_at timestamptz DEFAULT now(),
 pages jsonb NOT NULL, paper_set char(1) NOT NULL, responses text NOT NULL,
 reason text NOT NULL, current boolean DEFAULT true,
 FOREIGN KEY(test_id,student_id) REFERENCES omr_roster ON DELETE CASCADE);
CREATE UNIQUE INDEX omr_current ON omr_scans(test_id,student_id) WHERE current;
CREATE TABLE omr_grades (
 request_id uuid REFERENCES omr_scans ON DELETE CASCADE,version int,
 score numeric NOT NULL,max_marks numeric NOT NULL,counts jsonb NOT NULL,
 PRIMARY KEY(request_id,version));
CREATE TABLE omr_events (
 test_id uuid REFERENCES omr_exams ON DELETE CASCADE, actor uuid REFERENCES users,
 created_at timestamptz DEFAULT now(), action text NOT NULL, detail jsonb);
`,
};
