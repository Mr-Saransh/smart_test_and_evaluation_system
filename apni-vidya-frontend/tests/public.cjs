// Run after npm run build with playwright-core and CHROME_PATH. All traffic is intercepted.
const { chromium } = require('playwright-core');
const assert = require('node:assert/strict');
const { join, basename } = require('node:path');
const { readFileSync } = require('node:fs');
const dist = join(__dirname, '../dist');
const headers = Object.fromEntries(require('../vercel.json').headers[0].headers.map(h => [h.key, h.value]));
const origin = 'https://lms.example.test';

async function main() {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH, headless: true });
  try {
    const page = await browser.newPage();
    page.setDefaultTimeout(6000);
    // Compress the public form timeout for the stalled-request regression.
    await page.addInitScript(() => {
      const delay = window.setTimeout.bind(window);
      window.setTimeout = (fn, ms, ...args) => delay(fn, ms === 20000 ? 1000 : ms, ...args);
    });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => { if (/Content Security Policy/i.test(m.text())) errors.push(m.text()); });
    let attempts = 0;
    await page.route('**/*', async route => {
      const url = new URL(route.request().url());
      const path = url.pathname;
      if (path.startsWith('/api/')) {
        const cors = { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Headers': 'content-type' };
        if (route.request().method() === 'OPTIONS') return route.fulfill({ headers: cors, status: 204 });
        const reply = (status, json) => route.fulfill({ status, headers: cors, json });
        if (path === '/api/institutes/enroll/example') return reply(200, {
          name: 'Example Institute', city: 'Agartala', state: 'Tripura', logo_url: '/favicon.svg',
          batches: [{ id: 'abc', name: 'Class 10', description: 'Weekend classes' }],
          courses: [{ name: 'Mathematics', fee_amount: 500, batch_id: 'abc' }], form_token: 'test',
        });
        if (path === '/api/enrollment/request/example') {
          const body = route.request().postDataJSON();
          assert.equal(body.batch_id, 'abc');
          assert.equal(body.website, '');
          assert.equal(body.consent, true);
          assert.equal(body.student_phone, '9123456789');
          attempts++;
          if (attempts === 1) return reply(400, { error: 'Validation failed', details: [{message: 'Check the student phone.'}] });
          if (attempts === 2) {
            await new Promise(resolve => setTimeout(resolve, 1600));
            return route.abort().catch(() => {});
          }
          if (attempts === 3) return reply(410, { error: 'Expired' });
          return reply(201, { request: { id: 'example' } });
        }
        if (path === '/api/auth/login') return reply(401, { error: 'Invalid credentials' });
        return reply(404, {error:'Unknown request'});
      }
      if (url.origin !== origin) return route.abort();
      if (path.startsWith('/assets/')) return route.fulfill({path: join(dist, 'assets', basename(path))});
      if (path === '/favicon.svg') return route.fulfill({path: join(dist, 'favicon.svg')});
      return route.fulfill({ path: join(dist,'index.html'), headers });
    });

    for (const route of ['/', '/login', '/admin-portal', '/signup', '/forgot-password', '/reset-password', '/privacy', '/terms', '/enroll/example?batch=abc']) {
      await page.goto(origin + route);
      await page.locator('h1').first().waitFor();
      await page.evaluate(() => document.fonts.ready);
      for (const width of [1280, 390, 320]) {
        await page.setViewportSize({width, height: 850});
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width, route + ' at ' + width);
        if (process.env.AV_SHOTS && width !== 320) await page.screenshot({
          path: join(process.env.AV_SHOTS,(route.split('/')[1] || 'home') + width + '.png'), fullPage: route !== '/',
        });
      }
      if (route === '/') {
        assert.equal(await page.locator('a[href*="admin"]').count(), 0);
        const styles = await page.locator('.av-action').evaluateAll(list => list.map(el => {
          const s = getComputedStyle(el);
          return [s.backgroundColor,s.boxShadow,s.borderRadius].join('/');
        }));
        assert.equal(new Set(styles).size, 1);
        await page.locator('.av-choices button').nth(1).click();
        await page.getByText('Offline OMR', { exact: true }).click();
        assert.equal(await page.locator('.av-choices [aria-pressed=true]').count(), 1);
      }
      if (route === '/login') {
        assert.equal(await page.getByLabel('Remember me').isChecked(), false);
        await page.locator('#login-identifier').fill('account@example.org');
        await page.locator('#login-password').fill('example');
        await page.keyboard.press('Tab');
        assert.equal(await page.locator('.auth-eye-btn:focus-visible').count(), 1);
        await page.locator('.auth-submit-btn').click();
        await page.getByRole('alert').waitFor();
      }
      if (route === '/signup') {
        assert.equal(await page.locator('#consent').isChecked(), false);
        await page.locator('#signup-password').fill('Example12!');
        await page.getByText('Strong password').waitFor();
      }
    }
    await page.getByText('Weekend classes', {exact:false}).waitFor();
    await page.locator('#student_name').fill('Sample Student');
    await page.locator('#student_phone').fill('123');
    const send = page.getByRole('button', {name:'Submit Enrollment Request'});
    await send.click();
    assert.match(await page.getByRole('alert').innerText(), /10-digit/);
    await page.locator('#student_phone').fill('+91 9123456789');
    await send.click();
    assert.match(await page.getByRole('alert').innerText(), /consent/);
    assert.equal(attempts, 0);
    await page.locator('#consent').check();
    await send.click();
    await page.getByText('Check the student phone.').waitFor();
    assert.ok(await send.isEnabled());
    await send.click();
    await page.getByText(/request timed out/).waitFor();
    assert.ok(await send.isEnabled());
    await send.click();
    await page.getByText(/Form renewed/).waitFor();
    assert.equal(await page.locator('#student_name').inputValue(), 'Sample Student');
    await send.click();
    await page.getByText('Enrollment request received').waitFor();
    assert.equal(attempts, 4);
    assert.deepEqual(errors, []);
    assert.match(readFileSync(join(dist,'robots.txt'),'utf8'), /Disallow: \/superadmin/);
    assert.doesNotMatch(readFileSync(join(dist,'sitemap.xml'),'utf8'), /admin/);
    console.log('Public pages, form errors, retries, CSP, demo and responsive layouts passed.');
  } finally { await browser.close(); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
