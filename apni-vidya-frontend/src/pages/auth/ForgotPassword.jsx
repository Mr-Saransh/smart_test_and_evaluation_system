import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { POST } from '../../utils/api';
import { BrandMark, ArrowRightIcon, ShieldIcon } from '../../components/common/Icons';
import edtechBg from '../../assets/edtech_auth_bg.jpg';
import './Auth.css';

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
    <div className="auth-container">
      {/* Background illustration & ambient glowing orbs */}
      <div className="auth-bg-layer" style={{ backgroundImage: `url(${edtechBg})` }} />
      <div className="auth-bg-tint" />
      <div className="auth-gradient-orb auth-orb-1" />
      <div className="auth-gradient-orb auth-orb-2" />

      <div className="auth-split">
        {/* Desktop Left Hero */}
        <div className="auth-left">
          <Link to="/" className="auth-brand" style={{ textDecoration: 'none' }}>
            <div className="auth-brand-icon">
              <BrandMark size={26} />
            </div>
            <h1>Apni Vidya</h1>
          </Link>

          <div className="auth-hero">
            <h2>Reset your password securely.</h2>
            <p>
              Use the email address on your account to request a six-digit reset code.
            </p>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8, opacity: 0.9, fontSize: 13 }}>
            <ShieldIcon size={16} color="#a5b4fc" />
            <span>Reset codes expire after 10 minutes</span>
          </div>
        </div>

        {/* Right Area */}
        <div className="auth-right">
          {/* Mobile Top Brand Header */}
          <Link to="/" className="mobile-auth-header">
            <div className="logo-badge">
              <BrandMark size={26} />
            </div>
            <div className="logo-text">Apni Vidya</div>
          </Link>
          <div className="mobile-auth-tagline">Password Recovery</div>

          {/* Form Card */}
          <div className="auth-card-container">
            <div className="auth-card">
              {sent ? (
                <div style={{ textAlign: 'center' }}>
                  <div style={{
                    width: 60,
                    height: 60,
                    borderRadius: 16,
                    background: '#dcfce7',
                    color: '#16a34a',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    margin: '0 auto 16px',
                    fontSize: 28,
                    fontWeight: 900
                  }}>
                    ✓
                  </div>
                  <h2 className="h2" style={{ marginBottom: 8 }}>Check your email</h2>
                  <p className="muted" style={{ marginBottom: 24 }}>
                    If this email matches an active account, look for a six-digit code in your inbox or spam folder. It expires in 10 minutes.
                  </p>
                  <Link to="/reset-password" state={{ email: email.trim() }} className="auth-submit-btn" style={{ textDecoration: 'none', justifyContent: 'center' }}>
                    Enter Reset Code <ArrowRightIcon size={16} />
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
                    <h2 className="h2">Forgot Password</h2>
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
                      {!loading && <ArrowRightIcon size={16} />}
                    </button>
                  </form>
                  <div className="auth-footer">
                    Remember your password?{' '}
                    <Link to="/login">Sign in</Link>
                  </div>
                </>
              )}
            </div>
          </div>

          <div className="auth-bottom-brand-note">
            © {new Date().getFullYear()} Apni Vidya • Fast, Secure & Reliable
          </div>
        </div>
      </div>
    </div>
  );
}
