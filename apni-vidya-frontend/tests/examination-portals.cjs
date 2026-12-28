// Run against the local Vite proxy and an isolated seed_omr.js account file.
const { chromium } = require('playwright-core');
const assert = require('node:assert/strict');
const { accounts } = JSON.parse(require('node:fs').readFileSync(process.argv[2]));
const origin = 'http://127.0.0.1:' + (Number(process.env.AV_TEST_PORT) || 5178);
const cases = [
  ['superadmin', 'System User Monitor', 'users'],
  ['admin', 'Examination overview', 'reports'],
  ['teacher', 'My examinations', 'tests'],
  ['parent', 'Family overview', 'progress'],
  ['student', 'My examinations', 'tests'],
];
async function check() {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH, headless: true });
  try {
    for (const [index, [role, label, link]] of cases.entries()) {
      const p = await browser.newPage();
      const errors = [];
      p.on('pageerror', (e) => errors.push(e.message));
      await p.route('https://**/*', (r) => r.abort());
      const { email, password } = accounts[index];
      const login = await p.request.post(origin + '/api/auth/login', {
        data: { identifier: email, password },
      });
      assert.equal(login.status(), 200);
      await p.addInitScript((t) => localStorage.setItem('av2_token', t), (await login.json()).token);
      const home = origin + '/' + role;
      await p.goto(home);
      await p.locator('h1').filter({ hasText: label }).first().waitFor();
      if (index === 0) await p.locator('.monitor-table-card tbody tr').first().waitFor();
      if (index === 3 || index === 4) await p.locator('.exam-metrics').first().waitFor();
      const nav = await p.locator('.sidebar-nav').textContent();
      assert.doesNotMatch(nav, /Attendance|Fees|Courses|Timetable|Planner|Materials|Live Classes/i);
      for (const width of [1920, 1440, 1280, 1024, 900, 769, 768, 430, 390, 360, 320]) {
        await p.setViewportSize({ width, height: 820 });
        await p.waitForTimeout(250);
        const problems = await p.evaluate(() => {
          const w = document.documentElement.clientWidth;
          const bad = [
            ...document.querySelectorAll('.main-content-area :is(button,input,select,.monitor-metric-card)'),
          ]
            .filter((el) => el.offsetWidth && el.getBoundingClientRect().right > w + 1)
            .map((el) => el.className);
          if (document.documentElement.scrollWidth > w) bad.push('page');
          const table = document.querySelector('.monitor-table-card .tblwrap');
          if (table && table.scrollWidth > table.clientWidth + 1) bad.push('table');
          return bad;
        });
        assert.deepEqual(problems, [], role + ' at ' + width + ' px ' + problems);
      }
      await p.goto(home + '/' + link);
      await p.locator('.page-content').waitFor();
      await p.goto(home + '/' + ['attendance', 'fees', 'planner', 'materials', 'timetable'][index]);
      await p.getByText('Page Not Found', { exact: true }).waitFor();
      assert.deepEqual(errors, []);
      await p.close();
      console.log('Passed', role);
    }
  } finally {
    await browser.close();
  }
}
check().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
