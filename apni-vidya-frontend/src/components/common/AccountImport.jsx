import '../../omr/omr.css';
import React, { useState } from 'react';
import { POST, toast } from '../../utils/api';
import * as XLSX from 'xlsx';
export default function AccountImport({ root = false, done }) {
  const [rows, set] = useState([]),
    [result, show] = useState(null),
    [busy, wait] = useState(false);
  const fields = ['role', 'name', 'email', 'phone', 'link'];
  function template() {
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([fields]), 'Accounts');
    XLSX.writeFile(wb, 'accounts.xlsx');
  }
  function edit(list) {
    set(list);
    show(null);
  }
  async function read(file) {
    if (!file) return;
    try {
      if (file.size > 2000000 || !file.name.toLowerCase().endsWith('.xlsx')) throw Error();
      const data = new Uint8Array(await file.arrayBuffer());
      if (data[0] !== 80 || data[1] !== 75) throw Error();
      const wb = XLSX.read(data, { sheetRows: 52 });
      const list = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: '', raw: false });
      if (!list.length || list.length > 50) throw Error();
      edit(list.map((row) => Object.fromEntries(fields.map((k) => [k, String(row[k] || '').trim()]))));
    } catch {
      toast('Choose the Excel template with 1–50 rows, up to 2 MB.');
    }
  }
  async function submit() {
    wait(true);
    try {
      const r = await POST('/auth/import-accounts', { rows, confirm: result?.valid === rows.length });
      show(r);
      if (r.created) {
        set([]);
        done();
      }
    } catch {
    } finally {
      wait(false);
    }
  }
  return (
    <details className="omr" style={{ paddingBottom: 10 }}>
      <summary>{root ? 'Create institute accounts' : 'Add or import students, teachers and parents'}</summary>
      <p>
        {root
          ? 'Use institute_admin and enter the institute name in Link.'
          : 'Enter student, teacher or parent. Link is the active batch name for a student, subject for a teacher, or existing six-digit child IDs separated by commas for a parent. Format IDs as text.'}
      </p>
      <fieldset disabled={busy}>
        <div className="bar">
          <button onClick={template}>Excel template</button>
          <label className="file">
            Open Excel
            <input
              type="file"
              accept=".xlsx"
              onChange={(e) => {
                read(e.target.files[0]);
                e.target.value = '';
              }}
            />
          </label>
          <button
            disabled={rows.length >= 50}
            onClick={() =>
              edit([
                ...rows,
                { role: root ? 'institute_admin' : 'student', name: '', email: '', phone: '', link: '' },
              ])
            }
          >
            + Add row
          </button>
        </div>
        {rows.map((row, i) => (
          <div className="line" key={i}>
            <div className="fields">
              {fields.map((k) => (
                <label key={k}>
                  {k}
                  <input
                    value={row[k]}
                    onChange={(ev) =>
                      edit(rows.map((r, j) => (j === i ? { ...r, [k]: ev.target.value } : r)))
                    }
                  />
                </label>
              ))}
            </div>
            <button onClick={() => edit(rows.filter((_, j) => j !== i))}>Remove row {i + 2}</button>
            {result?.errors
              ?.filter((e) => e.row === i + 2)
              .map((e) => (
                <strong key={e.row}> {e.message}</strong>
              ))}
          </div>
        ))}
        {rows.length > 0 && (
          <button className="primary" onClick={submit}>
            {busy
              ? 'Processing…'
              : result?.valid === rows.length
                ? 'Create accounts and email invitations'
                : 'Validate rows'}
          </button>
        )}
        {result?.created && (
          <>
            <p>Copy any undelivered temporary passwords now. They are only shown once.</p>
            {result.created.map((r) => (
              <p key={r.email}>
                {r.email} · {r.institute_code} · {r.public_id} · {r.password || 'Email sent'}
              </p>
            ))}
            <button onClick={() => show(null)}>Dismiss</button>
          </>
        )}
      </fieldset>
    </details>
  );
}
