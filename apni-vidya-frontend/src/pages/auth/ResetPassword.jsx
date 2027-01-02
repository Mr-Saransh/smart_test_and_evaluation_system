import { useState } from 'react';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import { POST } from '../../utils/api';
import { ArrowRight, CircleCheck } from 'lucide-react';
import { validatePassword, passwordStrength } from '../../utils/helpers';
import { AuthShell } from './AuthShell';

export function ResetPassword() {
  const { state } = useLocation();
  const [form, setForm] = useState({ email: state?.email || '', otp: '', new_password: '' });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);
  const navigate = useNavigate();

  const set = (k) => (e) => setForm(prev => ({
    ...prev,
    [k]: k === 'otp'
      ? e.target.value.replace(/\D/g, '').slice(0, 6)
      : e.target.value
  }));
  const pwdCheck = validatePassword(form.new_password);
  const pwdPct = passwordStrength(form.new_password);
  const pwdColor = pwdPct >= 80 ? '#10b981' : pwdPct >= 50 ? '#f59e0b' : '#ef4444';

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.email.trim() || form.otp.length !== 6 || !form.new_password) {
      setError('All fields are required');
      return;
    }
    if (!pwdCheck.valid) { setError(pwdCheck.message); return; }
    setLoading(true);
    setError('');
    try {
      await POST('/auth/reset', form);
      setSuccess(true);
      setTimeout(() => navigate('/login', { replace: true }), 2000);
    } catch (err) {
      setError(err.message || 'Reset failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell>
      {success ? (
        <div role="status" style={{ textAlign: 'center' }}>
          <CircleCheck className="auth-success" size={48} />
          <h1 style={{ marginBottom: 8 }}>Password Reset!</h1>
          <p className="muted" style={{ marginBottom: 20 }}>
            Your password has been successfully updated. Redirecting to sign in...
          </p>
        </div>
      ) : (
        <>
          <div className="auth-card-header">
            <h1>Reset Password</h1>
            <p className="muted">Enter the code from your email within 10 minutes.</p>
          </div>
          <form onSubmit={handleSubmit} className="auth-form">
            {error && <div role="alert" className="auth-error">{error}</div>}
            <div className="field">
              <label htmlFor="reset-email">Email address</label>
              <input id="reset-email" className="inp" type="email" required
                value={form.email} autoComplete="email" onChange={set('email')} />
            </div>
            <div className="field">
              <label htmlFor="reset-otp">6-Digit Code</label>
              <input
                id="reset-otp" required inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}"
                className="inp"
                type="text"
                value={form.otp}
                onChange={set('otp')}
                placeholder="••••••"
                maxLength={6}
                style={{ letterSpacing: '0.3em', textAlign: 'center', fontSize: 18, fontWeight: 700 }}
              />
            </div>
            <div className="field">
              <label htmlFor="reset-password">New Password</label>
              <input
                id="reset-password"
                className="inp"
                type="password"
                value={form.new_password}
                onChange={set('new_password')}
                placeholder="At least 8 characters"
                autoComplete="new-password"
              />
              {form.new_password && (
                <>
                  <div className="pwd-strength" style={{ marginTop: 8 }}>
                    <div className="pwd-strength-fill" style={{ width: `${pwdPct}%`, background: pwdColor }} />
                  </div>
                  <div className="field-hint" role="status" style={{ fontWeight: 600 }}>
                    {pwdCheck.valid ? 'Strong password' : pwdCheck.message}
                  </div>
                </>
              )}
            </div>
            <button type="submit" className="auth-submit-btn" disabled={loading} style={{ marginTop: 8 }}>
              {loading ? 'Resetting...' : 'Reset Password'}
              {!loading && <ArrowRight size={16} />}
            </button>
          </form>
          <div className="auth-footer">
            <Link to="/forgot-password">Request a new code</Link> &middot; <Link to="/login">Back to Sign In</Link>
          </div>
        </>
      )}
    </AuthShell>
  );
}
