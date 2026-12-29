import { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { POST } from '../../utils/api';
export function AccountId() {
  const { user, institute, updateUser } = useAuth();
  const [sent, send] = useState(false),
    [code, set] = useState('');
  const [busy, setBusy] = useState(false);
  async function verify(confirm) {
    if (busy) return;
    setBusy(true);
    try {
      await POST('/auth/verify-email', confirm ? { otp: code } : {},
        confirm ? 'Email verified' : 'Check your email for a code');
      if (confirm) updateUser({ email_verified: true });
      send(!confirm);
      set('');
    } catch {
      // The API displays delivery and validation errors.
    } finally {
      setBusy(false);
    }
  }
  return (
    <details style={{ marginBottom: 12, fontSize: 13 }}>
      <summary style={{ cursor: 'pointer' }}>
        Account · {institute?.institute_code && institute.institute_code+" · "} {user.public_id}
      </summary>
      {user.email_verified && <p>Email verified for OTP login</p>}
      {user.email && institute && !user.email_verified && (
        <div>
          {user.email}{' '}
          {sent && (
            <input
              aria-label="Verification code"
              inputMode="numeric"
              maxLength={6}
              value={code}
              autoComplete="one-time-code" onChange={(e) => set(e.target.value.replace(/\D/g, ''))}
            />
          )}{' '}
          <button className="btn bs" disabled={busy || (sent && code.length !== 6)} onClick={() => verify(sent)}>
            {sent ? 'Confirm code' : 'Verify email for OTP login'}
          </button>
          {sent && <button className="btn bs" disabled={busy} onClick={() => verify(false)}>Resend code</button>}
        </div>
      )}
    </details>
  );
}
