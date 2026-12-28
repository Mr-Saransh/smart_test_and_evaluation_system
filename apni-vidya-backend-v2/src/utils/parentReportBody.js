function compactPct(v) {
  if (v === null || v === undefined) return '—';
  const n = Number(v);
  if (Number.isNaN(n)) return '—';
  return n.toFixed(0) + '%';
}

// Build the SMS body for a parent. `instituteName` is the prefix; `report` is
// the buildStudentReport() shape from controllers/dashboard.js.
function parentReportBody(instituteName, report) {
  const name = report?.student?.name || 'your child';
  const avgPct = compactPct(report?.performance?.average_pct);
  const taken = report?.performance?.tests_taken || 0;

  const recent = report?.performance?.recent_tests?.[0];
  const recentTxt = recent
    ? ` Last test ${recent.title}: ${compactPct(recent.percentage)} (rank ${recent.rank || '-'}).`
    : '';

  const weak = report?.swot?.weaknesses?.[0]?.topic;
  const focusTxt = weak ? ` Focus: ${weak}.` : '';

  return `${instituteName}: Update for ${name}. Average score ${avgPct} over ${taken} test(s).${recentTxt}${focusTxt}`;
}

// Same composer for students — slightly different wording ("Your" not "for X").
function studentReportBody(instituteName, report) {
  const avgPct = compactPct(report?.performance?.average_pct);
  const taken = report?.performance?.tests_taken || 0;
  const recent = report?.performance?.recent_tests?.[0];
  const recentTxt = recent
    ? ` Last test ${recent.title}: ${compactPct(recent.percentage)} (rank ${recent.rank || '-'}).`
    : '';
  const weak = report?.swot?.weaknesses?.[0]?.topic;
  const focusTxt = weak ? ` Focus: ${weak}.` : '';
  return `${instituteName}: Your progress. Average score ${avgPct} over ${taken} test(s).${recentTxt}${focusTxt}`;
}

// Advance a "next_run_at" timestamp by the cadence. Always returns a UTC
// Date object. Caller persists it.
function nextRunAfter(cadence, from = new Date()) {
  const d = new Date(from.getTime());
  if (cadence === 'daily') d.setUTCDate(d.getUTCDate() + 1);
  else if (cadence === 'weekly') d.setUTCDate(d.getUTCDate() + 7);
  else if (cadence === 'monthly') d.setUTCMonth(d.getUTCMonth() + 1);
  else d.setUTCDate(d.getUTCDate() + 1);
  return d;
}

module.exports = { parentReportBody, studentReportBody, nextRunAfter };
