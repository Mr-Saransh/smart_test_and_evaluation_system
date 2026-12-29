# Apni Vidya — Merged Setup (ek hi website, ek hi port)

Backend (`apni-vidya-backend-v2`) already is designed to serve the frontend's
built files directly (`src/server.js` mein `express.static` + SPA fallback
route already hai) — bas dono ko sahi tarike se jodne ka step missing tha.
Ab `merge_and_run.sh` woh sab ek command mein kar deta hai.

## Ek baar ka setup (pehli dafa hi karna hai)

1. PostgreSQL database ready rakho (local ya cloud — Railway/Supabase/Neon
   sab chalega).
2. Backend ke liye `.env` banao:
   ```bash
   cd apni-vidya-backend-v2
   cp .env.example .env
   ```
   Fir `.env` mein kam se kam ye 2 cheezein bharo:
   - `DATABASE_URL=postgresql://user:pass@host:5432/dbname`
   - `JWT_SECRET=` — koi bhi random 32+ character string (ye command chala
     ke bana sakte ho: `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`)

   Email OTP aur password recovery ke liye `SMTP_EMAIL` aur
   `SMTP_APP_PASSWORD` set karo. Existing `SMTP_USER` aur `SMTP_PASS`
   bhi supported hain. Phone number se password login hota hai. OTP
   sirf email par aata hai. SMS provider ki zaroorat nahi hai.

## Authentication deployment

Run `npm test` and `npm run test:auth` in `apni-vidya-backend-v2` with
development dependencies installed. The authentication integration suite
uses disposable PostgreSQL data and a test mailbox.

For a database already at migration 017, `npm run migrate:auth` applies
only 018 and 023. Run it before deploying the new API. It assigns permanent
user IDs and institute codes and adds email recovery and session revocation.
For a fresh database or a full exam release, `npm run migrate` applies the
entire schema, including 019 through 022. The merge script below runs the
**full** migration command.

Deploy the backend and frontend together. The merged build uses `/api`.
For a separate frontend deployment, point `VITE_API_URL` at the matching
API including its `/api` path. Set `FRONTEND_URL` to the public frontend
origin and `NODE_ENV=production` on the backend.

The seven-day trial begins when an administrator creates the institute.
After password sign-in, open Account to verify the email for institute
OTP login. Reset codes expire after ten minutes and sign-in codes after
five. Accounts without email need administrator assistance for recovery.

## Har baar chalane ke liye (ek hi command)

Project root (`apni_vidya_latest/`) se:
```bash
chmod +x merge_and_run.sh
./merge_and_run.sh
```
Ye script:
1. Frontend install + `npm run build` karta hai
2. Us build ko `apni-vidya-backend-v2/public/` mein copy karta hai
3. Backend install + DB migrations (`npm run migrate`) chalata hai
4. Backend start karta hai (`npm start`)

Terminal mein jo bhi port dikhega (default `http://localhost:3000`) — wahi
browser mein kholo. Ab UI aur API dono **ussi ek URL** se serve ho rahe hain,
isliye "backend se connected nahi" wala issue nahi aayega — koi separate
frontend server, koi cross-port/CORS mismatch nahi.

## Roz-roz development ke liye (optional, merge ke bina)

Agar baar-baar full rebuild nahi karna, do terminals mein:
```bash
# Terminal 1
cd apni-vidya-backend-v2 && npm run dev

# Terminal 2
cd apni-vidya-frontend && npm run dev
```
`vite.config.js` mein ab ek dev-proxy add kar diya hai jo `/api/*` calls ko
automatically backend (default `localhost:3000`) tak forward kar deta hai —
isliye dev mode mein bhi frontend↔backend connected rahega, merge kiye bina.
Agar backend kisi aur port pe hai to `VITE_BACKEND_URL=http://localhost:XXXX`
env var set karke chalao.
