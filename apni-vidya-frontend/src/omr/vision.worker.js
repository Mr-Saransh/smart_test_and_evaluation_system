import jsQR from 'jsqr';
import cvURL from '@techstark/opencv-js/dist/opencv.js?url';

let ready;
async function recognize({ image, layout: l, sensitivity = 0 }) {
  ready ??= import(/* @vite-ignore */ cvURL).then(() => self.cv);
  const cv = await ready;
  const stack = [];
  const use = (mat) => {
    stack.push(mat);
    return mat;
  };
  const mat = () => use(new cv.Mat());
  const indicators = [false, false, false, false];
  function fail(message) {
    throw Object.assign(Error(message), { indicators });
  }
  try {
    const src = use(cv.matFromImageData(image)),
      gray = mat(),
      blur = mat(),
      mask = mat();
    cv.cvtColor(src, gray, cv.COLOR_RGBA2GRAY);
    cv.GaussianBlur(gray, blur, new cv.Size(5, 5), 0);
    cv.adaptiveThreshold(blur, mask, 255, cv.ADAPTIVE_THRESH_GAUSSIAN_C, cv.THRESH_BINARY_INV, 51, 2);
    const contours = use(new cv.MatVector()),
      hier = mat();
    cv.findContours(mask, contours, hier, cv.RETR_LIST, cv.CHAIN_APPROX_SIMPLE);
    const w = gray.cols,
      h = gray.rows,
      short = Math.min(w, h);
    const corners = [
      [0, 0],
      [w, 0],
      [w, h],
      [0, h],
    ];
    const candidates = corners.map(() => []);
    for (let i = 0; i < contours.size(); i++) {
      const c = contours.get(i);
      try {
        const area = cv.contourArea(c);
        if (area < (short * 0.018) ** 2 || area > (short * 0.105) ** 2) continue;
        const r = cv.boundingRect(c),
          ratio = r.width / r.height;
        if (ratio < 0.82 || ratio > 1.22 || area < 0.68 * r.width * r.height) continue;
        const m = cv.moments(c),
          x = m.m10 / m.m00,
          y = m.m01 / m.m00;
        const k = y < h / 2 ? (x < w / 2 ? 0 : 1) : x < w / 2 ? 3 : 2;
        const dist = Math.hypot((x - corners[k][0]) / w, (y - corners[k][1]) / h);
        if (dist > 0.43) continue;
        let dark = 0;
        for (let a = -2; a <= 2; a++)
          for (let b = -2; b <= 2; b++)
            if (blur.data[Math.round(y + a * r.height * 0.14) * w + Math.round(x + b * r.width * 0.14)] < 145)
              dark++;
        if (dark < 24) continue;
        candidates[k].push({ x, y, size: Math.sqrt(area), dist });
        indicators[k] = true;
      } finally {
        c.delete();
      }
    }
    if (indicators.includes(false)) fail('Keep all four markers in view');
    const pts = candidates.map((list) => list.sort((a, b) => a.dist - b.dist)[0]);
    const sizes = pts.map((p) => p.size),
      mean = sizes.reduce((a, b) => a + b) / 4;
    if (mean < 25 || sizes.some((x) => Math.abs(x / mean - 1) > 0.22))
      fail('Move closer and keep the camera parallel');
    const edges = pts.map((p, i) => Math.hypot(p.x - pts[(i + 1) % 4].x, p.y - pts[(i + 1) % 4].y));
    const landscape = edges[0] > edges[1];
    const ratio = landscape ? edges[0] / edges[1] : edges[1] / edges[0];
    if (Math.abs(ratio - 1.484) > 0.29 || Math.abs(Math.min(...edges) / mean - 18) > 4)
      fail('Invalid marker geometry');
    const dst = use(
      cv.matFromArray(
        4,
        1,
        cv.CV_32FC2,
        l.markers.flatMap(([x, y]) => [x * l.width, y * l.height]),
      ),
    );
    const rect = mat(),
      region = mat();
    let code;
    for (const offset of landscape ? [1, 3] : [0, 2]) {
      const from = use(
        cv.matFromArray(
          4,
          1,
          cv.CV_32FC2,
          pts.flatMap((_, i) => {
            const p = pts[(i + offset) % 4];
            return [p.x, p.y];
          }),
        ),
      );
      const transform = use(cv.getPerspectiveTransform(from, dst));
      cv.warpPerspective(gray, rect, transform, new cv.Size(l.width, l.height));
      const crop = use(
        rect.roi(
          new cv.Rect(
            Math.round(l.qr[0] * l.width) - 24,
            Math.round(l.qr[1] * l.height) - 24,
            l.size + 48,
            l.size + 48,
          ),
        ),
      );
      cv.cvtColor(crop, region, cv.COLOR_GRAY2RGBA);
      code = jsQR(new Uint8ClampedArray(region.data), region.cols, region.rows, {
        inversionAttempts: 'dontInvert',
      })?.data;
      if (code) break;
    }
    if (!code) fail('QR unreadable. Check focus and lighting.');
    const page = l.pages.find((p) => p.code === code);
    if (!page) fail('Wrong exam, page or layout version');
    cv.GaussianBlur(rect, blur, new cv.Size(5, 5), 0);
    cv.adaptiveThreshold(blur, mask, 255, cv.ADAPTIVE_THRESH_GAUSSIAN_C, cv.THRESH_BINARY_INV, 51, 2);
    let weak = 0,
      total = 0;
    function density([nx, ny]) {
      const x = Math.round(nx * l.width),
        y = Math.round(ny * l.height);
      let dark = 0,
        n = 0,
        paper = 0,
        border = 0;
      for (let j = -6; j <= 6; j++) {
        paper += blur.data[(y + j) * l.width + x - 20] + blur.data[(y + j) * l.width + x + 20];
        border += blur.data[(y + j) * l.width + x - 14] + blur.data[(y + j) * l.width + x + 14];
      }
      paper /= 26;
      total++;
      if (paper < 92 || border / 26 > paper - 27) weak++;
      for (let a = -10; a <= 10; a++)
        for (let b = -10; b <= 10; b++)
          if (a * a + b * b <= 100) {
            const k = (y + a) * l.width + x + b;
            const contrast = 1 - blur.data[k] / Math.max(1, paper);
            if (contrast > 0.42 || (mask.data[k] && contrast > 0.11)) dark += Math.min(1, contrast * 1.18);
            n++;
          }
      return dark / n;
    }
    function read(row, labels) {
      const values = row.map(density);
      const delta = Math.max(-0.08, Math.min(0.08, sensitivity));
      const filled = values.map((v, i) => (v >= 0.45 - delta ? i : -1)).filter((i) => i >= 0);
      const unclear = values.some((v) => v >= 0.22 - delta && v < 0.51 - delta);
      const mark = unclear ? '?' : filled.length > 1 ? 'X' : filled.length ? labels[filled[0]] : '-';
      const confidence =
        unclear || filled.length > 1
          ? 0
          : Math.round(
              100 *
                Math.min(
                  ...values.map((v) =>
                    v < 0.25 - delta ? 1 - v / (0.25 - delta) : Math.min(1, (v - 0.35 + delta) / 0.42),
                  ),
                ),
            );
      return { mark, confidence };
    }
    const digits = l.digits.map((col) => read(col, '0123456789')),
      set = read(l.sets, 'ABCD');
    const id = digits.map((d) => (/\d/.test(d.mark) ? d.mark : '?')).join('');
    const answers = page.rows.map((row) => read(row, 'ABCD'));
    if (weak / total > 0.24) fail('Bubble outlines too faint or misaligned. Retake.');
    return {
      code,
      id,
      set: 'ABCD'.includes(set.mark) ? set.mark : '?',
      detected: answers.map((r) => r.mark).join(''),
      confidence: answers.map((r) => r.confidence),
      identityConfidence: Math.min(set.confidence, ...digits.map((d) => d.confidence)),
      pixels: new Uint8ClampedArray(rect.data),
    };
  } finally {
    for (const m of stack.reverse()) m.delete();
  }
}
self.onmessage = async ({ data }) => {
  try {
    const r = await recognize(data);
    self.postMessage(r, [r.pixels.buffer]);
  } catch (e) {
    self.postMessage({ error: e.message || 'Unreadable image', indicators: e.indicators });
  }
};
