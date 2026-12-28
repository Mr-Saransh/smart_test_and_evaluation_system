import { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { POST } from '../../utils/api';
export function AccountId() {
  const { user, institute } = useAuth();
  const [sent, send] = useState(false),
    [code, set] = useState('');
  async function verify() {
    try {
      await POST(
        '/auth/verify-email',
        code ? { otp: code } : {},
        sent ? 'Email verified' : 'Check your email for a code',
      );
      send(!sent);
      set('');
    } catch {}
  }
  return (
    <details style={{ marginBottom: 12, fontSize: 13 }}>
      <summary style={{ cursor: 'pointer' }}>
        Account · {institute?.institute_code && institute.institute_code+" · "} {user.public_id}
      </summary>
      {user.email && institute && (
        <div>
          {user.email}{' '}
          {sent && (
            <input
              aria-label="Verification code"
              inputMode="numeric"
              maxLength={6}
              value={code}
              onChange={(e) => set(e.target.value)}
            />
          )}{' '}
          <button className="btn bs" disabled={sent && code.length !== 6} onClick={verify}>
            {sent ? 'Confirm code' : 'Verify email for OTP login'}
          </button>
        </div>
      )}
    </details>
  );
}
