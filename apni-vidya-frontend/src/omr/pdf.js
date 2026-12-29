import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import QRCode from 'qrcode';
const w = 595.276,
  h = 841.89,
  scale = w / 1240;
const black = rgb(0, 0, 0);
export function download(bytes, name, type = 'application/pdf') {
  const url = URL.createObjectURL(new Blob([bytes], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 3000);
}
export function printed(e, set) {
  return e.mapping[set].map(({ i, order }) => {
    const q = e.paper[i];
    return {
      ...q,
      options: order.map((k) => q.options[k]),
      answer: 'ABCD'[order.indexOf('ABCD'.indexOf(e.key[i]))],
    };
  });
}
// Standard PDF fonts cover Latin text. Shape other scripts and math with
// the device fonts before embedding only those lines in the in-memory PDF.
function typography(doc, font, bold = false) {
  const pending = [];
  const canvas = document.createElement('canvas'),
    ctx = canvas.getContext('2d');
  const configure = (size) => {
    ctx.font = (bold ? 'bold ' : '') + size * 4 + 'px sans-serif';
  };
  const supported = (t) => /^[\x20-\x7e\xa0-\xff]*$/.test(t);
  function width(t, size) {
    if (supported(t)) return font.widthOfTextAtSize(t, size);
    configure(size);
    return ctx.measureText(t).width / 4;
  }
  function draw(page, t, { x, y, size }) {
    if (supported(t)) return page.drawText(t, { x, y, size, font, color: black });
    pending.push(async () => {
      canvas.width = Math.ceil(width(t, size) * 4) + 12;
      canvas.height = Math.ceil(size * 8);
      configure(size);
      ctx.fillStyle = 'black';
      ctx.fillText(t, 4, size * 5);
      const png = await doc.embedPng(canvas.toDataURL('image/png'));
      page.drawImage(png, {
        x: x - 1,
        y: y + size * 1.25 - canvas.height / 4,
        width: canvas.width / 4,
        height: canvas.height / 4,
      });
    });
  }
  return {
    draw,
    width,
    async save() {
      for (const job of pending) await job();
      return doc.save();
    },
  };
}
export async function sheets(e, students = [{}]) {
  const doc = await PDFDocument.create(),
    font = await doc.embedFont(StandardFonts.HelveticaBold);
  const writer = typography(doc, font, true);
  const l = e.layout;
  const codes = await Promise.all(
    l.pages.map(async (p) =>
      doc.embedPng(await QRCode.toDataURL(p.code, { margin: 3, scale: 8, errorCorrectionLevel: 'M' })),
    ),
  );
  for (const student of students)
    for (const [page, p] of l.pages.entries()) {
      const a = doc.addPage([w, h]);
      function text(value, x, y, size = 19, max = 980) {
        const t = String(value);
        const s = Math.min(size * scale, (max * scale) / writer.width(t, 1));
        writer.draw(a, t, { x: x * scale, y: h - y * scale, size: s, font, color: black });
      }
      function rect(x, y, width, height, filled = false) {
        a.drawRectangle({
          x: x * scale,
          y: h - (y + height) * scale,
          width: width * scale,
          height: height * scale,
          ...(filled ? { color: black } : { borderWidth: 0.8, borderColor: black }),
        });
      }
      function bubble([x, y], filled = false) {
        a.drawCircle({
          x: x * w,
          y: h - y * h,
          size: l.radius * scale,
          borderWidth: 0.95,
          borderColor: black,
          ...(filled ? { color: black } : {}),
        });
      }
      l.markers.forEach(([x, y]) => rect(x * l.width - 29.5, y * l.height - 29.5, 59, 59, true));
      text(e.institute, 150, 92, 31, 780);
      text('PAGE ' + p.number + ' / ' + l.pages.length, 954, 91, 18, 136);
      text(e.title, 150, 147, 32, 920);
      text(e.subject + '   /   ' + e.date + '   /   ' + e.batch, 150, 190, 22, 930);
      text('Exam ID    ' + e.id + '     /     Layout ' + l.version, 150, 225, 17);
      text(
        'Name    ' + (student.full_name || '__________________________________________________________'),
        150,
        270,
        21,
        930,
      );
      text('STUDENT ID', 154, 313);
      l.digits.forEach((col, i) => {
        rect(156 + i * 57, 328, 46, 46);
        if (student.public_id) text(student.public_id[i], 170 + i * 57, 361, 27);
        col.forEach((pt, j) => {
          if (!i) text(j, 125, 411 + j * 38, 17);
          bubble(pt, String(j) === student.public_id?.[i]);
        });
      });
      text('PAPER SET', 570, 367, 23);
      text('Mark exactly one assigned set.', 570, 401, 18);
      l.sets.forEach((pt, i) => {
        text('ABCD'[i], 597 + i * 61, 450);
        bubble(pt);
      });
      a.drawImage(codes[page], {
        x: l.qr[0] * w,
        y: h - l.qr[1] * h - l.size * scale,
        width: l.size * scale,
        height: l.size * scale,
      });
      text('Fill circles completely in black or blue ink.', 570, 556, 19);
      text(
        student.public_id ? 'Check your ID and mark your set on every page.' : 'Repeat your ID and set on every page.',
        570, 588, 19,
      );
      text('Student signature    _______________________', 570, 665);
      text('Invigilator                 _______________________', 570, 731);
      rect(130, 783, 980, 2, true);
      p.rows.forEach((row, j) => {
        const x = 211 + Math.floor(j / 20) * 251,
          y = 858 + (j % 20) * 40;
        text(page * 80 + j + 1, x - 67, y + 7, 20);
        row.forEach((pt, k) => {
          if (j % 20 === 0) text('ABCD'[k], x + k * 45 - 7, 824);
          bubble(pt);
        });
      });
      text('Keep all four black squares visible. Do not fold or write across the circles.', 152, 1674, 18);
    }
  return writer.save();
}
export async function papers(e, sets, keys) {
  const doc = await PDFDocument.create(),
    font = await doc.embedFont(StandardFonts.Helvetica);
  const writer = typography(doc, font);
  for (const set of sets) {
    let a, y;
    function next() {
      a = doc.addPage([w, h]);
      y = h - 46;
      a.drawText(
        (keys ? 'Teacher key v' + e.version : 'Question paper') + '   /   Set ' + set + '   /   ' + e.date,
        { x: 38, y, size: 12, font },
      );
      y -= 28;
    }
    function line(t, size = 11) {
      let row = '';
      for (const word of String(t).split(/\s+/)) {
        if (writer.width(row + ' ' + word, size) > 515 && row) {
          draw(row);
          row = '';
        }
        for (const c of word) {
          if (writer.width(row + c, size) > 515) {
            draw(row);
            row = '';
          }
          row += c;
        }
        row += ' ';
      }
      draw(row);
      function draw(value) {
        if (y < 42) next();
        writer.draw(a, value, { x: 38, y, size, font });
        y -= size + 5;
      }
    }
    next();
    line(e.institute + ' / ' + e.title, 15);
    line(
      e.subject +
        '   ·   ' +
        e.duration_min +
        ' min   ·   ' +
        e.total_marks +
        ' marks   ·   +' +
        e.marks_per_question +
        ' / -' +
        e.negative_marks_per_question,
    );
    y -= 12;
    const qs = printed(e, set);
    if (keys) line(qs.map((q, i) => i + 1 + '. ' + q.answer).join('     '), 13);
    else
      qs.forEach((q, i) => {
        if (y < 146) next();
        line(i + 1 + '. ' + q.text, 12);
        q.options.forEach((o, j) => line('    ' + 'ABCD'[j] + ') ' + o));
        y -= 10;
      });
  }
  return writer.save();
}
