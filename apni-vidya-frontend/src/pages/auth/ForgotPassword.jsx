import { useState } from 'react';
import { Link } from 'react-router-dom';
import { POST } from '../../utils/api';
import { ArrowRight, CircleCheck } from 'lucide-react';
import { AuthShell } from './AuthShell';

export function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (loading) return;
    setLoading(true);
    setError('');
    try {
      await POST('/auth/forgot', { email: email.trim() });
      setSent(true);
    } catch (err) {
      setError(err.message || 'Failed to send reset code');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell>
      {sent ? (
        <div role="status" style={{ textAlign: 'center' }}>
          <CircleCheck className="auth-success" size={48} />
          <h1 style={{ marginBottom: 8 }}>Check your email</h1>
          <p className="muted" style={{ marginBottom: 24 }}>
            If this email matches an active account, look for a six-digit code in your inbox or spam folder. It expires in 10 minutes.
          </p>
          <Link to="/reset-password" state={{ email: email.trim() }} className="auth-submit-btn" style={{ textDecoration: 'none', justifyContent: 'center' }}>
            Enter Reset Code <ArrowRight size={16} />
          </Link>
          <div className="auth-footer" style={{ marginTop: 20 }}>
            <button className="btn bs" type="button" onClick={() => setSent(false)}>Try another email or resend</button>
            <p>Wait a minute before requesting another code.</p>
            <Link to="/login">Back to Sign In</Link>
          </div>
        </div>
      ) : (
        <>
          <div className="auth-card-header">
            <h1>Forgot Password</h1>
            <p className="muted">Enter your account email. If you have no email on file, contact your institute administrator.</p>
          </div>
          <form onSubmit={handleSubmit} className="auth-form">
            {error && <div role="alert" className="auth-error">{error}</div>}
            <div className="field">
              <label htmlFor="forgot-email">Email address</label>
              <input id="forgot-email" className="inp" type="email" required
                value={email} disabled={loading} autoComplete="email"
                onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
            </div>
            <button type="submit" className="auth-submit-btn" disabled={loading} style={{ marginTop: 8 }}>
              {loading ? 'Sending Code...' : 'Send Reset Code'}
              {!loading && <ArrowRight size={16} />}
            </button>
          </form>
          <div className="auth-footer">
            Remember your password?{' '}
            <Link to="/login">Sign in</Link>
          </div>
        </>
      )}
    </AuthShell>
  );
}
