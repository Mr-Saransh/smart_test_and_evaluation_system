const db = require('../config/db');

async function getInstituteLeaderboard(req, res, next) {
  try {
    const { institute_id } = req.params;

    if(!await require('../utils/access').hasInstituteAccess(req.user,institute_id))return res.status(403).json({error:'Institute access denied'})
    // Fetch top students based on average score (min 1 test)
    const topStudents = await db.query(
      `SELECT s.id as student_id, u.full_name, b.name as batch_name,
              COUNT(ts.id) as tests_taken,
              ROUND(AVG(100.0 * ts.score / NULLIF(ts.max_marks,0)), 1) AS avg_score
       FROM students s
       JOIN users u ON s.user_id = u.id
       JOIN batches b ON s.batch_id = b.id
       JOIN test_submissions ts ON ts.student_id = s.id JOIN tests exam ON exam.id=ts.test_id AND exam.is_published AND exam.institute_id=s.institute_id AND ($2::uuid IS NULL OR exam.batch_id=b.id)
       WHERE s.institute_id = $1 AND ($2::uuid IS NULL OR EXISTS(SELECT FROM teachers f WHERE f.institute_id=s.institute_id AND f.user_id=$2 AND
        (b.teacher_id=f.id OR EXISTS(SELECT FROM batch_faculty l WHERE l.teacher_id=f.id AND l.batch_id=b.id))))
       GROUP BY s.id, u.full_name, b.name
       HAVING COUNT(ts.id) > 0
       ORDER BY avg_score DESC
       LIMIT 10`,
      [institute_id,req.user.role==='teacher'?req.user.id:null]
    );

    res.json({
      top_scorers: topStudents.rows
    });
  } catch (err) {
    next(err);
  }
}

// Calculate leaderboard for a specific batch
async function getBatchLeaderboard(req, res, next) {
  try {
    const { batch_id } = req.params;
    const { hasBatchAccess } = require('../utils/access');

    // Verify access
    if (req.user.role !== 'institute_admin' && req.user.role !== 'teacher') {
      return res.status(403).json({ error: 'Not authorized' });
    }
    const hasAccess = await hasBatchAccess(req.user, batch_id);
    if (!hasAccess) {
      return res.status(403).json({ error: 'Not authorized for this batch' });
    }

    const result = await fetchLeaderboardData(batch_id);
    res.json(result);
  } catch (err) {
    next(err);
  }
}

// Student gets their own batch's leaderboard
async function getMyLeaderboard(req, res, next) {
  try {
    const { getStudentForUser } = require('../utils/access');
    const student = await getStudentForUser(req.user.id);
    if (!student) {
      return res.status(403).json({ error: 'Only students can access this endpoint' });
    }
    if (!student.batch_id) {
      return res.json([]); // Not in a batch
    }

    const result = await fetchLeaderboardData(student.batch_id);
    res.json(result);
  } catch (err) {
    next(err);
  }
}

// Core DB aggregation
async function fetchLeaderboardData(batchId) {
  // 1. Fetch top scorers (same points-based logic as before)
  const scoreQuery = `
    SELECT
      s.id as student_id,
      u.full_name,
      b.name as batch_name,
      ROUND(AVG(100.0*ts.score/NULLIF(ts.max_marks,0)),2) as total_score,
      COUNT(DISTINCT ts.test_id) as tests_taken
    FROM students s
    JOIN users u ON u.id = s.user_id
    JOIN batches b ON s.batch_id = b.id
    JOIN test_submissions ts ON ts.student_id = s.id JOIN tests exam ON exam.id=ts.test_id AND exam.batch_id=b.id AND exam.is_published
    WHERE s.batch_id = $1
    GROUP BY s.id, u.full_name, b.name
    HAVING COUNT(DISTINCT ts.test_id) > 0
    ORDER BY total_score DESC, tests_taken ASC, u.full_name ASC
  `;
  const { rows: scoreRows } = await db.query(scoreQuery, [batchId]);

  // Assign ranks
  let currentRank = 1;
  let previousScore = null;
  let rankSkip = 0;

  const topScorers = scoreRows.map((row) => {
    const score = Number(row.total_score);
    if (previousScore === null) {
      previousScore = score;
    } else if (score < previousScore) {
      currentRank += 1 + rankSkip;
      rankSkip = 0;
      previousScore = score;
    } else {
      // Tie
      rankSkip++;
    }

    return {
      ...row,
      rank: currentRank,
      total_score: score,
      tests_taken: Number(row.tests_taken)
    };
  });

  return {
    top_scorers: topScorers
  };
}

module.exports = { getInstituteLeaderboard, getBatchLeaderboard, getMyLeaderboard };
