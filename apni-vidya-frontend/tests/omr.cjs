// Run with playwright-core, CHROME_PATH and an isolated seed file. No images written.
const { chromium } = require('playwright-core');
const assert = require('node:assert/strict');
const data = JSON.parse(require('fs').readFileSync(process.argv[2]));
async function check() {
  const url = 'http://127.0.0.1:' + (Number(process.env.AV_TEST_PORT) || 5178);
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH, headless: true });
  try {
    const p = await browser.newPage();
    const a = data.accounts.find((u) => u.role === 'teacher');
    const login = await p.request.post(url + '/api/auth/login', {
      data: { institute_code: a.institute_code, public_id: a.public_id, password: a.password },
    });
    assert.equal(login.status(), 200);
    const { token } = await login.json();
    const info = await (
      await p.request.get(url + '/api/tests/omr/' + data.exam, {
        headers: { Authorization: 'Bearer ' + token },
      })
    ).json();
    await p.addInitScript((t) => localStorage.setItem('av2_token', t), token);
    await p.goto(url + '/teacher/tests?omr=new');
    await p.locator('.omr textarea').first().waitFor();
    const counts = await p.evaluate(async () => {
      const { extract } = await import('/src/omr/documents.js');
      const { PDFDocument } = await import('/node_modules/pdf-lib/dist/pdf-lib.esm.js');
      const counts = [];
      for (const n of [1, 2]) {
        const doc = await PDFDocument.create();
        const page = doc.addPage([600, 800]);
        for (let j = 0; j < n; j++) {
          const rows = [j + 1 + '. Which number is even?', 'A. 1', 'B. 2', 'C. 3', 'D. 5', 'Answer: B'];
          rows.forEach((s, k) => page.drawText(s, { x: 35 + 300 * j, y: 750 - 25 * k, size: 11 }));
        }
        const result = await extract(new File([await doc.save()], 'test.pdf'), '', 'Math');
        counts.push(result.map((q) => [q.options.length, q.correct_index]));
      }
      return counts;
    });
    assert.deepEqual(counts, [
      [[4, 1]],
      [
        [4, 1],
        [4, 1],
      ],
    ]);
    const outputs = await p.evaluate(async ({ exam: e, rows }) => {
      const { sheets, papers } = await import('/src/omr/pdf.js');
      const { pdf, raster } = await import('/src/omr/documents.js');
      const { pixels, reader } = await import('/src/omr/vision.js');
      const r = reader(),
        l = e.layout;
      for (const keys of [true, false]) {
        const pages = await pdf(new Blob([await papers(e, e.sets, keys)]));
        if (pages.numPages < 4) throw Error('Missing paper sets');
        await pages.destroy();
      }
      const doc = await pdf(new Blob([await sheets(e, [rows[0]], 'C')]));
      const c = await raster(await doc.getPage(1));
      const ctx = c.getContext('2d');
      function fill(i, j, alpha = 1) {
        const [x, y] = l.pages[0].rows[i][j];
        ctx.beginPath();
        ctx.fillStyle = 'rgba(0,0,0,' + alpha + ')';
        ctx.arc(x * c.width, y * c.height, 15, 0, 7);
        ctx.fill();
      }
      fill(0, 0);
      fill(2, 1);
      fill(2, 3);
      fill(3, 3, 0.4);
      fill(4, 1, 0.28);

      const out = [];
      for (const mode of ['plain', 'turned', 'shadow', 'perspective', 'qr', 'missing']) {
        const a = document.createElement('canvas'),
          rot = mode === 'turned';
        a.width = rot ? c.height : c.width;
        a.height = rot ? c.width : c.height;
        const cx = a.getContext('2d');
        if (rot) {
          cx.translate(a.width, 0);
          cx.rotate(Math.PI / 2);
        }
        cx.drawImage(c, 0, 0);
        if (mode === 'perspective') {
          cx.fillStyle = 'white';
          cx.fillRect(0, 0, c.width, c.height);
          const q = 0.075;
          for (let y = 0; y < c.height; y++) {
            const t = y / c.height,
              s = 1 - q + t * q;
            cx.drawImage(
              c,
              0,
              (t / s) * (c.height - 1),
              c.width,
              1,
              ((1 - s) * c.width) / 2,
              y,
              c.width * s,
              1,
            );
          }
        }
        if (mode === 'shadow') {
          const gr = cx.createLinearGradient(0, 0, a.width, 0);
          gr.addColorStop(0, 'rgba(0,0,0,.42)');
          gr.addColorStop(1, 'transparent');
          cx.fillStyle = gr;
          cx.fillRect(0, 0, a.width, a.height);
        }
        if (mode === 'missing') {
          cx.fillStyle = 'white';
          cx.fillRect(0, 0, 150, 160);
        }
        try {
          const { pixels: _, ...scan } = await r.read(pixels(a), mode === 'qr' ? { ...l, pages: [] } : l);
          out.push([mode, scan]);
        } catch (err) {
          out.push([mode, err.message, err.indicators]);
        }
      }
      r.stop();
      await doc.destroy();
      return out;
    }, info);
    for (const [mode, scan] of outputs) {
      if (mode === 'qr' || mode === 'missing') {
        assert.equal(typeof scan, 'string');
        continue;
      }
      assert.equal(scan.id, info.rows[0].public_id);
      assert.equal(scan.set, 'C');
      assert.equal(scan.detected, 'A-X??-------', mode + ' ' + scan.detected);
    }
    console.log(
      'Passed single and two-column PDF, papers and keys, ID, set, rotated, shadow, perspective, faint, double, blank, partial erasure, wrong QR and missing marker',
    );
  } finally {
    await browser.close();
  }
}
check().catch((err) => {
  console.error(err.message);
  process.exitCode = 1;
});
