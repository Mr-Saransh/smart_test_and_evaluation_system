import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { POST, sessionRemembered } from '../../utils/api';
import { validatePassword, passwordStrength } from '../../utils/helpers';
import { ROLE_HOME } from '../../utils/constants';
import { ArrowRight } from 'lucide-react';
import { AuthShell } from './AuthShell';

export function ChangePassword() {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ current_password: '', new_password: '', confirm: '' });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const isForced = user?.must_reset_password;
  const set = (k) => (e) => setForm(prev => ({ ...prev, [k]: e.target.value }));
  const pwdCheck = validatePassword(form.new_password);
  const pwdPct = passwordStrength(form.new_password);
  const pwdColor = pwdPct >= 80 ? '#10b981' : pwdPct >= 50 ? '#f59e0b' : '#ef4444';

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!isForced && !form.current_password) { setError('Current password is required'); return; }
    if (!pwdCheck.valid) { setError(pwdCheck.message); return; }
    if (form.new_password !== form.confirm) { setError('Passwords do not match'); return; }

    setLoading(true);
    setError('');
    try {
      const { token } = await POST('/auth/change-password', {
        current_password: isForced ? undefined : form.current_password,
        new_password: form.new_password,
      });
      login({ ...user, must_reset_password: false }, token, sessionRemembered());
      navigate(user.role === 'student' && !user.profile_completed ? '/setup-profile' : ROLE_HOME[user.role], { replace: true });
    } catch (err) {
      setError(err.message || 'Failed to change password');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell>
      <div className="auth-card-header">
        <h1>
          {isForced ? 'Set Your Password' : 'Change Password'}
        </h1>
        <p className="muted">
          {isForced
            ? 'Your account requires a password update before proceeding.'
            : 'Update your password to keep your account secure'}
        </p>
      </div>
      <form onSubmit={handleSubmit} className="auth-form">
        {error && <div role="alert" className="auth-error">{error}</div>}

        {!isForced && (
          <div className="field">
            <label htmlFor="cp-current">Current Password</label>
            <input
              id="cp-current"
              className="inp"
              type="password"
              value={form.current_password}
              onChange={set('current_password')}
              placeholder="Enter current password"
              autoComplete="current-password"
            />
          </div>
        )}

        <div className="field">
          <label htmlFor="cp-new">New Password</label>
          <input
            id="cp-new"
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

        <div className="field">
          <label htmlFor="cp-confirm">Confirm New Password</label>
          <input
            id="cp-confirm"
            className="inp"
            type="password"
            value={form.confirm}
            onChange={set('confirm')}
            placeholder="Re-enter new password"
            autoComplete="new-password"
          />
        </div>

        <button type="submit" className="auth-submit-btn" disabled={loading} style={{ marginTop: 8 }}>
          {loading ? 'Updating Password...' : 'Update Password'}
          {!loading && <ArrowRight size={16} />}
        </button>
      </form>
    </AuthShell>
  );
}
