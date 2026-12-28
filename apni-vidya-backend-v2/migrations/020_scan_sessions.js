module.exports = {
  name: '020_scan_sessions',
  sql: `
CREATE TABLE omr_sessions(
 test_id uuid REFERENCES omr_exams ON DELETE CASCADE,
 device uuid NOT NULL,actor uuid REFERENCES users NOT NULL,
 opened_at timestamptz DEFAULT now(), PRIMARY KEY(test_id,device,actor)
);
`,
};
