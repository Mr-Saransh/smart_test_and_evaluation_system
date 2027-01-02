import { useEffect, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { CircleCheck, GraduationCap } from 'lucide-react';
import { enrollmentApi } from '../../utils/api';
import { isMobile, mobileDigits, mobileMessage } from '../../utils/mobile';
import { AuthShell, Consent } from '../auth/AuthShell';
import './EnrollmentForm.css';

export function EnrollmentForm() {
  const { slug } = useParams();
  const [params] = useSearchParams();
  const batch = params.get('batch') || params.get('batch_id') || '';
  return <Enrollment key={slug + '/' + batch} slug={encodeURIComponent(slug)} initialBatch={batch} />;
}

function InstituteDetails({ institute, batch }) {
  const [brokenLogo, setBrokenLogo] = useState(false);
  const courses = (institute.courses || []).filter(c => !batch || !c.batch_id || c.batch_id === batch.id);
  const location = [institute.city, institute.state].filter(Boolean).join(', ');
  return <header className="auth-card-header">
    {institute.logo_url && !brokenLogo
      ? <img className="enroll-logo" referrerPolicy="no-referrer" src={institute.logo_url} alt="" onError={() => setBrokenLogo(true)} />
      : <GraduationCap className="enroll-icon" size={34} aria-hidden="true" />}
    <h1>Enroll at {institute.name}</h1>
    {location && <p className="muted">{location}</p>}
    <div className="enroll-details">
      {batch && <p><strong>{batch.name}</strong>{batch.description && ' · ' + batch.description}</p>}
      {batch?.start_date && <p>Starts {batch.start_date.slice(0, 10)}{batch.end_date && ' · Ends ' + batch.end_date.slice(0, 10)}</p>}
      {courses.map((course, index) => <div key={index}>
        <strong>{course.name}</strong>
        {course.duration_days > 0 && ' · ' + course.duration_days + ' days'}
        {course.fee_amount > 0 && ' · ' + (course.fee_currency || 'INR') + ' ' + course.fee_amount.toLocaleString('en-IN')}
        {course.description && <p>{course.description}</p>}
      </div>)}
      <p>Confirm course availability, dates and fees with {institute.name} before joining.</p>
    </div>
  </header>;
}

function Enrollment({ slug, initialBatch }) {
  const [institute, setInstitute] = useState(null);
  const [refresh, setRefresh] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState('');
  const [form, setForm] = useState({
    student_name: '', student_phone: '', parent_name: '', parent_phone: '',
    batch_id: initialBatch, consent: false,
  });
  const batches = institute?.batches || [];
  const batch = batches.find(item => item.id === form.batch_id);

  useEffect(() => {
    let active = true;
    enrollmentApi('/institutes/enroll/' + slug).then(data => {
      if (!active) return;
      if (!data.name || !data.form_token) throw new Error('Could not load the enrollment form. Try again.');
      setInstitute(data);
    }).catch(err => {
      if (active) setError(err.status === 404 ? 'Institute not found. Check your enrollment link with the institute.' : err.message);
    });
    return () => { active = false; };
  }, [slug, refresh]);

  function renew() {
    setError('');
    setInstitute(null);
    setRefresh(value => value + 1);
  }

  const set = key => event => {
    const value = event.target.value;
    setForm(current => ({ ...current, [key]: key.endsWith('_phone') ? mobileDigits(value) : value }));
    setError('');
  };

  async function submit(event) {
    event.preventDefault();
    if (submitting) return;
    if (form.student_name.trim().length < 2) return setError('Enter the student’s full name.');
    if (!isMobile(form.student_phone)) return setError('Student phone — ' + mobileMessage);
    if (form.parent_phone && !isMobile(form.parent_phone)) return setError('Parent phone — ' + mobileMessage);
    if (form.batch_id && !batch) return setError('This batch is unavailable. Choose another batch or clear your selection.');
    if (!form.consent) return setError('Review the consent statement and check the box to continue.');

    setSubmitting(true);
    setError('');
    try {
      const website = event.currentTarget.elements.website.value;
      const result = await enrollmentApi('/enrollment/request/' + slug, { ...form, website, form_token: institute.form_token });
      if (!result.request?.id) throw new Error('We could not confirm your request. Try again or contact the institute.');
      setSubmitted(true);
    } catch (err) {
      if (err.status === 410) renew();
      else setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  if (!institute) return <AuthShell>
    {error ? <>
      <p role="alert" className="auth-error">{error}</p>
      <button className="auth-submit-btn" onClick={renew}>Try again</button>
    </> : <p role="status">Loading enrollment form…</p>}
  </AuthShell>;

  if (submitted) return <AuthShell>
    <div role="status">
      <CircleCheck className="auth-success" size={48} />
      <h1>Enrollment request received</h1>
      <p className="muted">{institute.name} will review your request{batch && ' for ' + batch.name}. Admission is pending. Contact the institute for approval status and sign-in details.</p>
    </div>
  </AuthShell>;

  return <AuthShell wide>
    <InstituteDetails institute={institute} batch={batch} />
    <form onSubmit={submit} noValidate>
      <fieldset className="enroll-inputs" disabled={submitting}>
        {refresh > 0 && <p role="status">Form renewed. Check your details and submit again.</p>}
        {(batches.length > 0 || form.batch_id) && <div className="field">
          <label htmlFor="batch-id">Batch</label>
          <select id="batch-id" className="inp" value={form.batch_id} onChange={set('batch_id')}>
            <option value="">Ask the institute to assign a batch</option>
            {form.batch_id && !batch && <option disabled value={form.batch_id}>Batch unavailable</option>}
            {batches.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
        </div>}
        <div className="enroll-fields">
          {['student', 'parent'].map(person => {
            const required = person === 'student';
            const label = required ? 'Student' : 'Parent or guardian';
            const name = person + '_name';
            const phone = person + '_phone';
            const invalid = Boolean(form[phone] && !isMobile(form[phone]));
            return <div key={person}>
              <div className="field">
                <label htmlFor={name}>{label} full name {required && '*'}</label>
                <input className="inp" id={name} maxLength={120} required={required} autoComplete={'section-' + person + ' name'}
                  value={form[name]} onChange={set(name)} />
              </div>
              <div className="field">
                <label htmlFor={phone}>{label} phone number {required && '*'}</label>
                <input className="inp" type="tel" id={phone} inputMode="numeric" required={required}
                  autoComplete={'section-' + person + ' tel'} value={form[phone]} onChange={set(phone)}
                  aria-invalid={invalid} aria-describedby={phone + '-hint'} placeholder="10-digit mobile number" />
                <small id={phone + '-hint'} className="field-hint" aria-live="polite">{invalid && mobileMessage}</small>
              </div>
            </div>;
          })}
        </div>
        <label className="enroll-trap" aria-hidden="true">Leave blank
          <input name="website" type="text" tabIndex={-1} autoComplete="off" />
        </label>
        <Consent checked={form.consent} onChange={consent => { setForm(prev => ({ ...prev, consent })); setError(''); }}>
          I am the adult student or their parent or legal guardian. I agree to Apni Vidya and {institute.name} using these details to review this request, contact us and create accounts if approved.
        </Consent>
      </fieldset>
      {error && <div className="auth-error" role="alert">{error}</div>}
      <button type="submit" className="auth-submit-btn" disabled={submitting}>
        {submitting ? 'Submitting…' : 'Submit Enrollment Request'}
      </button>
    </form>
  </AuthShell>;
}
