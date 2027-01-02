import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { POST } from '../../utils/api';
import { ArrowRight, LockKeyhole, UserRound, Mail, Phone } from 'lucide-react';
import { validatePassword, passwordStrength } from '../../utils/helpers';
import { isMobile, mobileDigits, mobileMessage } from '../../utils/mobile';
import { AuthShell, PasswordToggle, Consent } from './AuthShell';

export function Signup() {
  const [form, setForm] = useState({ full_name: '', phone: '', email: '', password: '', role: 'institute_admin', consent: false });
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const { login } = useAuth();
  const navigate = useNavigate();

  const set = (k) => (e) => setForm(prev => ({ ...prev, [k]: e.target.value }));

  const pwdCheck = validatePassword(form.password);
  const pwdPct = passwordStrength(form.password);
  const pwdColor = pwdPct >= 80 ? '#10b981' : pwdPct >= 50 ? '#f59e0b' : '#ef4444';

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.full_name || !form.phone || !form.email || !form.password) {
      setError('Full name, phone, email, and password are required');
      return;
    }
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(form.email.trim())) {
      setError('Please enter a valid email address');
      return;
    }
    if (!isMobile(form.phone)) {
      setError(mobileMessage);
      return;
    }
    if (!pwdCheck.valid) {
      setError(pwdCheck.message);
      return;
    }
    setLoading(true);
    setError('');
    try {
      const res = await POST('/auth/signup', {
        ...form,
        email: form.email.trim(),
        phone: form.phone.trim(),
        full_name: form.full_name.trim()
      });
      login(res.user, res.token);
      navigate('/admin/institute', { replace: true });
    } catch (err) {
      setError(err.message || 'Signup failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell>
      <div className="auth-card-header">
        <h1>Create institute account</h1>
        <p className="muted">Start a 7-day trial when you create your institute. No card required. Then ₹80 per student per month.</p>
      </div>

      <form onSubmit={handleSubmit} className="auth-form">
        {error && <div role="alert" className="auth-error">{error}</div>}

        <div className="field">
          <label htmlFor="signup-name">Full Name <span style={{ color: 'var(--color-error, #ef4444)' }}>*</span></label>
          <div className="auth-input-wrapper">
            <div className="auth-input-icon">
              <UserRound size={18} color="#64748b" />
            </div>
            <input
              id="signup-name" required maxLength={120}
              className="inp"
              type="text"
              value={form.full_name}
              onChange={set('full_name')}
              placeholder="e.g. Dr. Rajesh Sharma"
              autoComplete="name"
            />
          </div>
        </div>

        <div className="field">
          <label htmlFor="signup-phone">Phone Number <span style={{ color: 'var(--color-error, #ef4444)' }}>*</span></label>
          <div className="auth-input-wrapper">
            <div className="auth-input-icon">
              <Phone size={18} />
            </div>
            <input
              id="signup-phone"
              className="inp"
              type="tel"
              value={form.phone}
              onChange={(e) => setForm(prev => ({ ...prev, phone: mobileDigits(e.target.value) }))}
              placeholder="10-digit mobile number" required inputMode="numeric"
              autoComplete="tel"
            />
          </div>
        </div>

        <div className="field">
          <label htmlFor="signup-email">Email Address <span style={{ color: 'var(--color-error, #ef4444)' }}>*</span></label>
          <div className="auth-input-wrapper">
            <div className="auth-input-icon">
              <Mail size={18} />
            </div>
            <input
              id="signup-email" required
              className="inp"
              type="email"
              value={form.email}
              onChange={set('email')}
              placeholder="director@institute.com"
              autoComplete="email"
            />
          </div>
        </div>

        <div className="field">
          <label htmlFor="signup-password">Password *</label>
          <div className="auth-input-wrapper">
            <div className="auth-input-icon">
              <LockKeyhole size={18} color="#64748b" />
            </div>
            <input
              id="signup-password" required maxLength={128}
              className="inp"
              type={showPassword ? 'text' : 'password'}
              value={form.password}
              onChange={set('password')}
              placeholder="At least 8 characters"
              autoComplete="new-password"
              style={{ paddingRight: 44 }}
            />
            <PasswordToggle visible={showPassword} onChange={setShowPassword} />
          </div>
          {form.password && (
            <>
              <div className="pwd-strength" style={{ marginTop: 8 }}>
                <div className="pwd-strength-fill" style={{ width: `${pwdPct}%`, background: pwdColor }} />
              </div>
              <div className="field-hint" role="status" style={{ fontWeight: 700 }}>
                {pwdCheck.valid ? 'Strong password' : pwdCheck.message}
              </div>
            </>
          )}
        </div>

        <Consent checked={form.consent} onChange={consent => setForm(prev => ({ ...prev, consent }))}>
          I agree to Apni Vidya using my name, phone and email to set up and manage this institute account.
        </Consent>
        <button
          type="submit"
          className="auth-submit-btn"
          disabled={loading}
          style={{ marginTop: 8 }}
        >
          {loading ? 'Creating account...' : 'Create Account'}
          {!loading && <ArrowRight size={16} />}
        </button>
      </form>

      <div className="auth-footer">
        Already have an account?{' '}
        <Link to="/login">Sign in</Link>
      </div>
    </AuthShell>
  );
}
