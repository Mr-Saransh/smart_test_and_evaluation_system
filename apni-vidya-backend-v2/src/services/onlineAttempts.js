// Serialize starts and submissions per student, including requests from other devices.
// Use the database clock AFTER acquiring locks. A waiting transaction's now() is stale.
async function lockExam(client, user, testId) {
  const {
    rows: [student],
  } = await client.query('SELECT id,batch_id,institute_id FROM students WHERE user_id=$1 FOR UPDATE', [
    user.id,
  ]);
  const {
    rows: [test],
  } = await client.query("SELECT * FROM tests WHERE id=$1 AND exam_type='online' FOR SHARE", [testId]);
  if (!test) return { status: 404, error: 'Test not found' };
  if (
    !student ||
    !student.batch_id ||
    student.batch_id !== test.batch_id ||
    student.institute_id !== test.institute_id ||
    (user.institute_id && user.institute_id !== test.institute_id)
  )
    return { status: 403, error: 'Test is not assigned to your batch' };
  if (test.status !== 'active' || !test.is_published) return { status: 400, error: 'Test is not active' };
  return { test, student };
}

async function openAttempt(client, user, testId, requested) {
  const locked = await lockExam(client, user, testId);
  if (locked.error) return locked;
  const { student, test } = locked;
  const ids = [testId, student.id];
  // Existing submissions predate the clock table. They still consume attempts.
  const {
    rows: [last],
  } = await client.query(
    'SELECT attempt_number FROM test_submissions WHERE test_id=$1 AND student_id=$2 ORDER BY attempt_number DESC LIMIT 1',
    ids,
  );
  const {
    rows: [previous],
  } = await client.query(
    `
    SELECT id,attempt_number,finished_at,least(deadline,$3::timestamptz) AS deadline
    FROM online_attempts WHERE test_id=$1 AND student_id=$2 ORDER BY attempt_number DESC LIMIT 1`,
    [...ids, test.end_date],
  );
  const {
    rows: [{ server_now }],
  } = await client.query('SELECT clock_timestamp() AS server_now');
  if (test.start_date && server_now < test.start_date) return { status: 400, error: 'Test has not opened' };
  if (test.end_date && server_now >= test.end_date) return { status: 410, error: 'Test has closed' };
  const used = Math.max(previous?.attempt_number || 0, last?.attempt_number || 0);
  let attempt = previous && !previous.finished_at && previous.deadline > server_now ? previous : null;
  const number = attempt ? used : used + 1;
  if (number > (test.attempt_limit || 1))
    return { status: 409, error: 'Attempt limit reached. Completed and expired attempts count.' };
  if (requested !== undefined) {
    if (requested !== number) return { status: 409, error: 'Attempt changed. Reopen the test.' };
    if (!attempt) {
      const { rows } = await client.query(
        `
        INSERT INTO online_attempts(test_id,student_id,attempt_number,started_at,deadline)
        SELECT $1,$2,$3,stamp,least(stamp+make_interval(mins=>$4),$5::timestamptz)
        FROM (SELECT clock_timestamp() AS stamp) c
        WHERE $5::timestamptz IS NULL OR stamp<$5
        RETURNING id,attempt_number,deadline`,
        [...ids, number, test.duration_min, test.end_date],
      );
      if (!rows.length) return { status: 410, error: 'Test has closed' };
      attempt = rows[0];
    }
  }
  return { test, attempt, number };
}

// Claim once in the same transaction as grading. Rollback restores the attempt on failure.
async function finishAttempt(client, test, student, attemptId) {
  const {
    rows: [attempt],
  } = await client.query(
    `
    WITH tick AS (SELECT clock_timestamp() AS stamp)
    UPDATE online_attempts a SET finished_at=tick.stamp FROM tick
    WHERE a.test_id=$1 AND a.student_id=$2 AND a.id::text=$3 AND a.finished_at IS NULL
      AND a.attempt_number<=$4 AND tick.stamp>=a.started_at
      AND ($5::timestamptz IS NULL OR tick.stamp>=$5)
      AND tick.stamp<least(a.deadline,$6::timestamptz)
    RETURNING a.attempt_number,a.started_at,a.finished_at,
      ceil(extract(epoch FROM a.finished_at-a.started_at)/60)::int AS minutes`,
    [
      test.id,
      student.id,
      typeof attemptId === 'string' ? attemptId : null,
      test.attempt_limit || 1,
      test.start_date,
      test.end_date,
    ],
  );
  return attempt;
}
module.exports = { openAttempt, lockExam, finishAttempt };
