// Preserve existing additional teacher assignments when upgrading an institute.
// Only copy assignments within the same institute. Primary teachers stay on batches.
module.exports = {
  name: '021_batch_faculty',
  sql: `
    CREATE TABLE IF NOT EXISTS batch_faculty (
      batch_id uuid NOT NULL REFERENCES batches(id) ON DELETE CASCADE,
      teacher_id uuid NOT NULL REFERENCES teachers(id) ON DELETE CASCADE,
      PRIMARY KEY(batch_id, teacher_id)
    );
    INSERT INTO batch_faculty(batch_id, teacher_id)
    SELECT DISTINCT b.id, t.id FROM timetable_slots s
      JOIN batches b ON b.id=s.batch_id AND b.institute_id=s.institute_id
      JOIN teachers t ON t.id=s.teacher_id AND t.institute_id=b.institute_id
    WHERE b.teacher_id IS DISTINCT FROM t.id
    ON CONFLICT DO NOTHING;
  `
};
