import { Eye, EyeOff } from 'lucide-react';
import '../public/Public.css';
import './Auth.css';

export function AuthShell({ children, wide = false }) {
  return <main className="auth-container">
    <a href="/" className="auth-brand">
      <img src="/favicon.svg" width="46" height="34" alt="" />Apni Vidya
    </a>
    <div className={wide ? 'auth-card auth-wide' : 'auth-card'}>{children}</div>
    <footer className="auth-legal">
      <a href="/privacy">Privacy Policy</a>
      <a href="/terms">Terms of Service</a>
      <a href="mailto:apnividya.in@gmail.com">Support</a>
    </footer>
  </main>;
}

export function PasswordToggle({ visible, onChange }) {
  const Icon = visible ? EyeOff : Eye;
  return <button type="button" className="auth-eye-btn" onClick={() => onChange(!visible)}
    aria-label={visible ? 'Hide password' : 'Show password'}>
    <Icon size={19} aria-hidden="true" />
  </button>;
}

export function Consent({ children, checked, onChange }) {
  return <div className="auth-consent">
    <input id="consent" type="checkbox" checked={checked} required onChange={e => onChange(e.target.checked)} />
    <div>
      <label htmlFor="consent">{children} I agree to the Terms of Service.</label>
      {' '}<a href="/privacy" target="_blank" rel="noopener">Privacy Policy</a>
      {' · '}<a href="/terms" target="_blank" rel="noopener">Terms of Service</a>
    </div>
  </div>;
}
