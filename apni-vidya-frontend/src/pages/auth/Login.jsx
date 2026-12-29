import React, { useState } from 'react';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { ROLE_HOME } from '../../utils/constants';
import { POST } from '../../utils/api';
import { BrandMark, ArrowRightIcon, ShieldIcon, UsersIcon } from '../../components/common/Icons';
import edtechBg from '../../assets/edtech_auth_bg.jpg';
import './Auth.css';

export function Login() {
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [remember, setRemember] = useState(true);
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [method, setMethod] = useState('account');
  const [instituteCode, setInstituteCode] = useState('');
  const [notice, setNotice] = useState('');
  const [sending, setSending] = useState(false);
  const isOtp = method === 'otp';
  const isAccount = method === 'account';
  const identity = { public_id: identifier.trim(), institute_code: instituteCode.trim() };
  const validId = /^AVB\d{3,19}$/.test(identity.institute_code) && /^\d{6}$/.test(identity.public_id);

  function clearFeedback() {
    setNotice('');
    setError('');
    if (isOtp) setPassword('');
  }

  async function requestCode() {
    if (sending || loading) return;
    clearFeedback();
    if (!validId) {
      setError('Enter your institute code and six-digit user ID first.');
      return;
    }
    setSending(true);
    try {
      const result = await POST('/auth/login/otp', identity);
      setNotice(result.message);
    } catch (err) {
      setError(err.message);
    } finally {
      setSending(false);
    }
  }

  const handleLogin = async (e) => {
    e.preventDefault();
    if (sending || loading) return;
    if (!identifier.trim() || !password || (!isAccount && !validId)) {
      setError('Complete all sign-in fields');
      return;
    }

    setLoading(true);
    setError('');

    try {
      const credentials = isAccount ? { identifier: identifier.trim(), password } : { ...identity, [method]: password };
      const res = await POST('/auth/login', credentials);
      login(res.user, res.token, remember);

      if (res.user.must_reset_password) {
        navigate('/change-password', { replace: true });
        return;
      }

      if (res.user.role === 'student' && !res.user.profile_completed) {
        navigate('/setup-profile', { replace: true });
        return;
      }

      const from = location.state?.from?.pathname || ROLE_HOME[res.user.role] || '/';

      navigate(from, { replace: true });
    } catch (err) {
      setError(err.message || 'Login failed. Please check your credentials.');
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
        {/* Desktop Left Brand & Value Proposition */}
        <div className="auth-left">
          <Link to="/" className="auth-brand" style={{ textDecoration: 'none' }}>
            <div className="auth-brand-icon">
              <BrandMark size={26} />
            </div>
            <h1>Apni Vidya</h1>
          </Link>

          <div className="auth-hero">
            <h2>The smarter way to power your institute.</h2>
            <p>
              Run online tests, scan paper exams and track academic progress in one place.
            </p>

            <div className="auth-hero-features">
              <div className="auth-hero-feat-item">
                <span className="auth-hero-feat-bullet">✓</span>
                <span>QR-based rapid student self-onboarding</span>
              </div>
              <div className="auth-hero-feat-item">
                <span className="auth-hero-feat-bullet">✓</span>
                <span>Smartphone OMR scanning and review</span>
              </div>
              <div className="auth-hero-feat-item">
                <span className="auth-hero-feat-bullet">✓</span>
                <span>Individual reports for students and parents</span>
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8, opacity: 0.9, fontSize: 13 }}>
            <ShieldIcon size={16} color="#a5b4fc" />
            <span>Role-based access for your institute</span>
          </div>
        </div>

        {/* Right Auth Area (Mobile Header at Top, Form centered in middle) */}
        <div className="auth-right">
          {/* Mobile Top Brand Header with Crisp White Text */}
          <Link to="/" className="mobile-auth-header">
            <div className="logo-badge">
              <BrandMark size={26} />
            </div>
            <div className="logo-text">Apni Vidya</div>
          </Link>
          <div className="mobile-auth-tagline">Examinations and analytics</div>

          {/* Form Card */}
          <div className="auth-card-container">
            <div className="auth-card">
              <div className="auth-card-badge">
                ✨ Secure Portal Access
              </div>

              <div className="auth-card-header">
                <h2 className="h2">Welcome back</h2>
                <p className="muted">Use your account or institute ID</p>
              </div>

              <form onSubmit={handleLogin} className="auth-form">
                {error && <div className="auth-error" role="alert">{error}</div>}

                <div className="field">
                  <label htmlFor="login-method">Sign-in method</label>
                  <select id="login-method" className="inp" value={method} disabled={sending || loading}
                    onChange={e => {
                      setMethod(e.target.value);
                      setIdentifier('');
                      setPassword('');
                      setShowPassword(false);
                      clearFeedback();
                    }}>
                    <option value="account">Email or phone and password</option>
                    <option value="password">Institute ID and password</option>
                    <option value="otp">Institute ID and email OTP</option>
                  </select>
                </div>
                {!isAccount && (
                  <div className="field">
                    <label htmlFor="login-institute">Institute code</label>
                    <input id="login-institute" className="inp" required placeholder="AVB001"
                      pattern="AVB[0-9]{3,19}" maxLength={22} title="AVB followed by at least three digits"
                      disabled={sending || loading} value={instituteCode} autoComplete="off"
                      onChange={e => { setInstituteCode(e.target.value.trim().toUpperCase()); clearFeedback(); }} />
                  </div>
                )}
                <div className="field">
                  <label htmlFor="login-identifier">{isAccount ? 'Email or phone' : 'Six-digit user ID'}</label>
                  <div className="auth-input-wrapper">
                    <div className="auth-input-icon">
                      <UsersIcon size={18} color="#64748b" />
                    </div>
                    <input
                      id="login-identifier"
                      className="inp"
                      type="text"
                      value={identifier}
                      required disabled={sending || loading}
                      onChange={e => {
                        setIdentifier(isAccount ? e.target.value : e.target.value.replace(/\D/g, '').slice(0, 6));
                        clearFeedback();
                      }}
                      placeholder={isAccount ? 'Email or phone' : '000125'}
                      inputMode={isAccount ? 'text' : 'numeric'}
                      pattern={isAccount ? undefined : '[0-9]{6}'}
                      autoComplete="username"
                    />
                  </div>
                </div>

                <div className="field">
                  {isOtp && (
                    <>
                      <button className="btn bs" type="button" disabled={sending || loading} onClick={requestCode}>
                        {sending ? 'Requesting code...' : notice ? 'Resend email code' : 'Send email code'}
                      </button>
                      <p className="auth-code-note" role="status">{notice || 'Requires an email verified under Account.'}</p>
                    </>
                  )}
                  <label htmlFor="login-password">{isOtp ? 'Six-digit email code' : 'Password'}</label>
                  <div className="auth-input-wrapper">
                    <div className="auth-input-icon">
                      <ShieldIcon size={18} color="#64748b" />
                    </div>
                    <input
                      id="login-password"
                      className="inp"
                      key={method}
                      type={isOtp || showPassword ? 'text' : 'password'}
                      required disabled={sending || loading}
                      value={password}
                      onChange={e => setPassword(isOtp ? e.target.value.replace(/\D/g, '') : e.target.value)}
                      inputMode={isOtp ? 'numeric' : undefined}
                      pattern={isOtp ? '[0-9]{6}' : undefined}
                      maxLength={isOtp ? 6 : 128}
                      placeholder={isOtp ? 'Enter code' : 'Enter password'}
                      autoComplete={isOtp ? 'one-time-code' : 'current-password'}
                      style={{ paddingRight: 44 }}
                    />
                    {!isOtp && <button
                      type="button"
                      className="auth-eye-btn"
                      onClick={() => setShowPassword(!showPassword)}
                      title={showPassword ? 'Hide password' : 'Show password'}
                    >
                      {showPassword ? '👁️' : '👁️‍🗨️'}
                    </button>}
                  </div>
                </div>

                <div className="fxb auth-options" style={{ marginBottom: 20, marginTop: -4 }}>
                  <label className="checkbox-row" style={{ cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={remember}
                      onChange={(e) => setRemember(e.target.checked)}
                    />
                    <span style={{ fontSize: 13, color: '#334155', fontWeight: 600 }}>Remember me</span>
                  </label>
                  <Link to="/forgot-password" className="auth-link">Forgot password?</Link>
                </div>

                <button
                  type="submit"
                  className="auth-submit-btn"
                  disabled={loading || sending}
                >
                  {loading ? 'Signing in...' : 'Sign In'}
                  {!loading && <ArrowRightIcon size={16} />}
                </button>
              </form>

              <div className="auth-footer">
                New to Apni Vidya?{' '}
                <Link to="/signup">Create an institute account</Link>
              </div>
            </div>
          </div>

          {/* Bottom Copyright in Crisp White */}
          <div className="auth-bottom-brand-note">
            © {new Date().getFullYear()} Apni Vidya • Fast, Secure & Reliable
          </div>
        </div>
      </div>
    </div>
  );
}
