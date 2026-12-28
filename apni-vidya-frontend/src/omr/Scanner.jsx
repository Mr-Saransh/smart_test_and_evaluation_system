import React, { useEffect, useRef, useState } from 'react';
import { pixels, reader } from './vision';
import { kind, pdf, raster } from './documents';
import { toast } from '../utils/api';
import { printed } from './pdf';
async function* sources(files) {
  for (const file of files) {
    const type = await kind(file);
    if (type === 'docx') throw Error('Choose a PNG, JPEG or scanned PDF');
    if (type === 'pdf') {
      const doc = await pdf(file);
      try {
        for (let i = 1; i <= doc.numPages; i++) {
          const page = await doc.getPage(i);
          const frame = pixels(await raster(page));
          page.cleanup();
          yield frame;
        }
      } finally {
        await doc.destroy();
      }
    } else {
      const image = await createImageBitmap(file);
      let frame;
      try {
        frame = pixels(image);
      } finally {
        image.close();
      }
      yield frame;
    }
  }
}
function View({ buffer, layout: l, row }) {
  const ref = useRef();
  useEffect(() => {
    const c = ref.current,
      ctx = c.getContext('2d');
    const gray = new Uint8ClampedArray(l.width * l.height * 4);
    for (let i = 0; i < buffer.length; i++) {
      gray[i * 4] = gray[i * 4 + 1] = gray[i * 4 + 2] = buffer[i];
      gray[i * 4 + 3] = 255;
    }
    const dx = row ? Math.round(90 - row[0][0] * l.width) : 0,
      dy = row ? Math.round(24 - row[0][1] * l.height) : 0;
    ctx.putImageData(new ImageData(gray, l.width, l.height), dx, dy);
    return () => ctx.clearRect(0, 0, c.width, c.height);
  }, [buffer, l, row]);
  return (
    <canvas
      ref={ref}
      width={row ? 265 : l.width}
      height={row ? 48 : l.height}
      style={{ width: '100%', maxHeight: row ? 74 : '53dvh', objectFit: 'contain' }}
    />
  );
}
const names = { A: 'A', B: 'B', C: 'C', D: 'D', '-': 'Blank', X: 'Invalid', '?': 'Review' };
export default function Scanner({ e, rows, save, onBusy, pending }) {
  const l = e.layout,
    video = useRef(),
    stream = useRef(),
    worker = useRef(),
    files = useRef(),
    stable = useRef(''),
    busy = useRef(false);
  const [camera, setCamera] = useState(false),
    [torch, setTorch] = useState(null),
    [front, flip] = useState(false);
  const [pages, setPages] = useState([]),
    [manual, setManual] = useState(false),
    [fast, setFast] = useState(false);
  const [id, setId] = useState(''),
    [set, choose] = useState(''),
    [answers, mark] = useState(''),
    [reason, explain] = useState(''),
    [index, jump] = useState(0);
  const [msg, say] = useState('Align the entire sheet with the guide'),
    [corners, lights] = useState([]),
    [sensitivity, tune] = useState(0),
    [processing, wait] = useState(false);
  const [replace, allow] = useState(false),
    [more, next] = useState(0),
    [feedback, show] = useState('');
  useEffect(() => {
    if (!pages.length && !manual && !processing) return;
    const warn = (ev) => {
      ev.preventDefault();
      ev.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [pages, manual, processing]);
  const ready = manual || pages.length === l.pages.length;
  const current = rows.find((r) => r.public_id === id),
    duplicate = current?.request_id;
  const validSet = e.sets.includes(set);
  const key = validSet ? printed(e, set).map((q) => q.answer) : [];
  const score = [...answers].reduce(
    (sum, a, i) =>
      sum +
      (a === key[i]
        ? +e.marks_per_question
        : 'ABCD'.includes(a) || (a === 'X' && e.penalize_invalid)
          ? -e.negative_marks_per_question
          : 0),
    0,
  );
  const unresolved = answers.includes('?');
  const mustExplain =
    manual ||
    duplicate ||
    current?.absent ||
    pages.some(
      (p) => p.id !== id || p.set !== set || /[X?]/.test(p.detected) || p.confidence.some((v) => v < 40),
    ) ||
    pages.map((p) => p.detected).join('') !== answers;
  const locked =
    !ready ||
    processing ||
    !current ||
    !validSet ||
    unresolved ||
    (duplicate && !replace) ||
    (mustExplain && !reason.trim()) ||
    pending.some((r) => r.public_id === id);
  function stop() {
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
    if (video.current) video.current.srcObject = null;
    setCamera(false);
    setTorch(null);
  }
  useEffect(
    () => () => {
      stop();
      worker.current?.stop();
      files.current?.return();
    },
    [],
  );
  useEffect(() => {
    onBusy(!!pages.length || manual || processing || !!files.current);
  }, [pages, manual, processing]);
  function reset() {
    setPages([]);
    setManual(false);
    mark('');
    jump(0);
    explain('');
    setId('');
    choose('');
    allow(false);
    lights([]);
    stable.current = '';
  }
  async function cameraStart(facing) {
    stop();
    try {
      const media = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: facing ? 'user' : 'environment' },
          width: { ideal: 1920 },
          height: { ideal: 1920 },
        },
      });
      if (!video.current) {
        media.getTracks().forEach((t) => t.stop());
        return;
      }
      stream.current = media;
      video.current.srcObject = media;
      await video.current.play();
      setCamera(true);
      flip(facing);
      if (media.getVideoTracks()[0].getCapabilities?.().torch) setTorch(false);
    } catch {
      stop();
      say('Camera unavailable. Check HTTPS and permissions or upload a scan.');
    }
  }
  async function submit(data, person) {
    wait(true);
    try {
      const result = await save(data);
      show(
        person.full_name +
          ' · ' +
          (result.saved ? 'Saved · ' + (result.score ?? 'confirmed') : 'Pending sync'),
      );
      reset();
      next((x) => x + 1);
      say('Ready for next sheet');
    } catch (err) {
      say(err.message);
    } finally {
      wait(false);
    }
  }
  function payload(group, who, which, response) {
    return {
      request_id: crypto.randomUUID(),
      public_id: who,
      set: which,
      responses: response,
      manual,
      reason,
      replace: replace ? duplicate : undefined,
      pages: group.map(({ code, id, set, detected, confidence }) => ({
        code,
        id,
        set,
        detected,
        confidence,
      })),
    };
  }
  async function accept(p) {
    if (p.code !== l.pages[pages.length]?.code)
      throw Error('Expected page ' + (pages.length + 1) + '. Check the page order.');
    if (
      l.pages.length > 1 &&
      (p.id.includes('?') || !e.sets.includes(p.set) || (pages.length && (p.id !== id || p.set !== set)))
    )
      throw Error('Pages need the same readable ID and set. Retake or enter the full sheet manually.');
    const group = [...pages, p];
    const detected = group.map((x) => x.detected).join('');
    const confidence = group.flatMap((g) => g.confidence);
    const response = [...detected].map((a, i) => (a === 'X' || confidence[i] < 40 ? '?' : a)).join('');
    const person = rows.find((r) => r.public_id === p.id);
    setPages(group);
    setId(p.id);
    choose(p.set);
    mark(response);
    jump(Math.max(0, response.indexOf('?')));
    say('QR verified · ' + group.length + ' of ' + l.pages.length + ' pages');
    if (group.length < l.pages.length) {
      next((x) => x + 1);
      return;
    }
    if (
      fast &&
      person &&
      !person.request_id &&
      !person.absent &&
      !pending.some((d) => d.public_id === p.id) &&
      e.sets.includes(p.set) &&
      !response.includes('?') &&
      group.every((g) => g.identityConfidence >= 80 && g.confidence.every((v) => v >= 80))
    ) {
      await submit(payload(group, p.id, p.set, response), person);
    }
  }
  async function read(frame, auto = false) {
    worker.current ??= reader();
    const p = await worker.current.read(frame, l, sensitivity);
    lights([1, 1, 1, 1]);
    if (auto) {
      const signature = p.code + p.id + p.set + p.detected;
      if (signature !== stable.current) {
        stable.current = signature;
        say('QR verified · Hold still');
        return;
      }
    }
    stable.current = '';
    await accept(p);
  }
  async function capture(auto) {
    if (busy.current || ready || !video.current?.videoWidth) return;
    busy.current = true;
    if (!auto) wait(true);
    try {
      await read(pixels(video.current, auto ? 1550 : 2100), auto);
    } catch (err) {
      stable.current = '';
      lights(err.indicators || []);
      say(err.message);
    } finally {
      busy.current = false;
      wait(false);
    }
  }
  useEffect(() => {
    if (camera && !ready && !processing) {
      const timer = setInterval(() => capture(true), 900);
      return () => clearInterval(timer);
    }
  });
  async function advance() {
    if (!files.current || busy.current) return;
    busy.current = true;
    wait(true);
    try {
      const input = await files.current.next();
      if (input.done) {
        files.current = null;
        say(pages.length ? 'Upload the remaining pages' : 'Import complete');
        return;
      }
      await read(input.value);
    } catch (err) {
      say(err.message);
      lights(err.indicators || []);
      files.current?.return();
      files.current = null;
    } finally {
      busy.current = false;
      wait(false);
    }
  }
  useEffect(() => {
    if (files.current && !ready) advance();
  }, [more]);
  function cancel() {
    files.current?.return();
    files.current = null;
    reset();
    onBusy(false);
    say('Ready for a new sheet');
  }
  function answer(a) {
    const s = answers.slice(0, index) + a + answers.slice(index + 1);
    mark(s);
    jump(Math.min(s.length - 1, index + 1));
  }
  function confirm() {
    if (!locked) submit(payload(pages, id, set, answers), current);
  }
  useEffect(() => {
    function keydown(ev) {
      if (!ready || ev.ctrlKey || ev.altKey || ev.metaKey || /INPUT|TEXTAREA|SELECT/.test(ev.target.tagName))
        return;
      const k = ev.key.toUpperCase();
      if (['A', 'B', 'C', 'D', 'X', '-'].includes(k)) answer(k);
      else if (k === 'ARROWRIGHT') jump(Math.min(index + 1, answers.length - 1));
      else if (k === 'ARROWLEFT') jump(Math.max(index - 1, 0));
      else if (k === 'ENTER') confirm();
      else return;
      ev.preventDefault();
    }
    window.addEventListener('keydown', keydown);
    return () => window.removeEventListener('keydown', keydown);
  });
  const page = Math.floor(index / 80),
    buf = pages[page]?.pixels;
  return (
    <>
      <div className="split">
        <div className="panel">
          <div className="lens" hidden={!camera || ready}>
            <video playsInline muted ref={video} />
            <div className="guide">
              {[0, 1, 2, 3].map((k) => (
                <i key={k} className={corners[k] ? 'found' : ''} />
              ))}
            </div>
          </div>
          {ready && buf && <View buffer={buf} layout={l} />}
          {!ready && (
            <>
              <div className="bar">
                <button disabled={processing} onClick={() => (camera ? stop() : cameraStart(front))}>
                  {camera ? 'Stop camera' : 'Start camera'}
                </button>
                {camera && (
                  <>
                    <button onClick={() => cameraStart(!front)}>Switch</button>
                    {torch !== null && (
                      <button
                        onClick={async () => {
                          try {
                            await stream.current
                              .getVideoTracks()[0]
                              .applyConstraints({ advanced: [{ torch: !torch }] });
                            setTorch(!torch);
                          } catch {
                            setTorch(null);
                          }
                        }}
                      >
                        Torch {torch ? 'off' : 'on'}
                      </button>
                    )}
                    <button onClick={() => capture(false)}>Capture</button>
                  </>
                )}
                <label className="file">
                  Import scans
                  <input
                    disabled={processing}
                    type="file"
                    multiple
                    accept=".png,.jpg,.jpeg,.pdf"
                    onChange={(ev) => {
                      const inputs = Array.from(ev.target.files);
                      if (!inputs.length) return;
                      stop();
                      files.current = sources(inputs);
                      ev.target.value = '';
                      advance();
                    }}
                  />
                </label>
              </div>
              <label>
                Fill sensitivity {Math.round(sensitivity * 100)}
                <input
                  type="range"
                  min="-8"
                  max="8"
                  value={Math.round(sensitivity * 100)}
                  onChange={(ev) => tune(+ev.target.value / 100)}
                />
              </label>
              <label>
                <input type="checkbox" checked={fast} onChange={(ev) => setFast(ev.target.checked)} />{' '}
                Auto-save confident sheets
              </label>
              <p>
                Upload pages in order or hold the page still for automatic capture. Leave all four markers
                visible.
              </p>
              {!pages.length && (
                <button
                  disabled={processing}
                  onClick={() => {
                    stop();
                    setManual(true);
                    mark('?'.repeat(e.paper.length));
                    say('Manual entry · Check the physical sheet');
                  }}
                >
                  Enter manually
                </button>
              )}
            </>
          )}
          <p role="status">{msg}</p>
          {processing && <progress />}
          {feedback && <strong>{feedback}</strong>}
          <p>Images stay in memory until you finish or leave. Keep the original paper for disputes.</p>
        </div>
        <div className="panel">
          {!ready ? (
            <h3>
              Waiting for page {pages.length + 1} / {l.pages.length}
            </h3>
          ) : (
            <>
              <div className="fields">
                <label>
                  Student ID
                  <input
                    maxLength={6}
                    list="roster"
                    inputMode="numeric"
                    disabled={!manual && pages.length > 1}
                    value={id}
                    onChange={(ev) => {
                      setId(ev.target.value);
                      allow(false);
                    }}
                  />
                </label>
                <datalist id="roster">
                  {rows.map((r) => (
                    <option key={r.public_id} value={r.public_id}>
                      {r.full_name}
                    </option>
                  ))}
                </datalist>
                <label>
                  Set
                  <select
                    value={validSet ? set : ''}
                    disabled={!manual && pages.length > 1}
                    onChange={(ev) => choose(ev.target.value)}
                  >
                    <option value="">Check set</option>
                    {e.sets.map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                  </select>
                </label>
              </div>
              <h3>
                {current?.full_name || 'Check student ID'} ·{' '}
                {validSet && !unresolved ? +score.toFixed(3) + ' provisional' : 'Review required'}
              </h3>
              {duplicate && (
                <label>
                  <input type="checkbox" checked={replace} onChange={(ev) => allow(ev.target.checked)} />{' '}
                  Replace existing set {current.paper_set} · {current.score} marks · {current.responses}
                </label>
              )}
              {pending.some((r) => r.public_id === id) && <p>Already pending sync</p>}
              {buf && (
                <>
                  <View buffer={buf} layout={l} row={l.pages[page].rows[index % 80]} />
                  <small>
                    Page {page + 1} · Detected {names[pages[page].detected[index % 80]]} · Confidence{' '}
                    {pages[page].confidence[index % 80]}%
                  </small>
                </>
              )}
              <div className="bar">
                <strong>Q{index + 1}</strong>
                {['A', 'B', 'C', 'D', '-', 'X'].map((a) => (
                  <button key={a} aria-pressed={answers[index] === a} onClick={() => answer(a)}>
                    {names[a]}
                  </button>
                ))}
                {unresolved && <button onClick={() => jump(answers.indexOf('?'))}>Next unresolved</button>}
              </div>
              <p>Arrows move · A–D answer · − blank · X invalid · Enter saves</p>
              <div className="grid">
                {[...answers].map((a, i) => {
                  const status =
                    a === '?'
                      ? 'review'
                      : a === '-'
                        ? 'blank'
                        : a === 'X'
                          ? 'invalid'
                          : !validSet
                            ? 'review'
                            : a === key[i]
                              ? 'correct'
                              : 'incorrect';
                  return (
                    <button key={i} aria-current={i === index} className={status} onClick={() => jump(i)}>
                      {i + 1} · {a}
                      <small>{status}</small>
                    </button>
                  );
                })}
              </div>
              {mustExplain && (
                <label>
                  Review reason
                  <input value={reason} maxLength={350} onChange={(ev) => explain(ev.target.value)} />
                </label>
              )}
            </>
          )}
        </div>
      </div>
      {(pages.length > 0 || manual) && (
        <div className="actions">
          <button disabled={processing} onClick={cancel}>
            Discard / retake
          </button>
          {ready && (
            <button className="primary" disabled={!!locked} onClick={confirm}>
              Save & next sheet
            </button>
          )}
        </div>
      )}
    </>
  );
}
