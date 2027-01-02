# Public LMS review AV-REV-2027-01

## Release sequence

1. Back up the target database. From `apni-vidya-backend-v2`, run `npm run migrate` before starting the updated API. Migration 024 adds reset timing, enrollment limits, single-use form IDs and consent timestamps. It updates city values matching Agratala in Tripura, ignoring case and surrounding whitespace. It leaves historical consent unknown.
2. Release the API and web application together. Older clients lack the required consent and form token. Reload open signup and enrollment tabs. The backend's checked-in public files use the same-origin `/api` build. A separate Vercel frontend uses the configured `VITE_API_URL`. If that origin changes, update `connect-src` in the frontend's `vercel.json` too.
3. Keep the existing JWT secret stable across instances. Check that exactly one trusted proxy supplies the client address to Express. Confirm that the configured SMTP account can deliver recovery and lockout mail. Verify the browser response headers, robots file, sitemap, enrollment and Razorpay checkout in staging.
4. Give platform staff the existing unlinked `/admin-portal` address. The two old aliases now show the missing-page view. Privileged API access still requires authentication and the super-admin role.

## Findings and decisions

| Review | Changes |
| --- | --- |
| 1.1, 4.1 | Removed public administrator links. Added crawler rules, a public sitemap and noindex headers for private pages. |
| 1.2 | A replacement reset code retains recent failures. Five failed checks trigger a ten-minute recovery lock, a server warning and an email through existing SMTP. Ordinary sign-in remains available. |
| 1.3 | Hidden field, signed institute-specific ticket valid from one second to one hour, one successful submission per ticket, and ten POST attempts per address per ten minutes across instances. This does not verify a human or stop distributed submissions. No CAPTCHA subscription or external challenge service. |
| 1.4, 1.5, 3.5 | Privacy and terms pages, mandatory consent recorded at signup and enrollment, footer links, contact information and removal of unsupported claims. |
| 1.6 | Hosting and Express frame restrictions and content policies. Browser session storage by default. |
| 2.1–2.4 | Inline failures and timeout, mobile checks for both numbers, batch validation, logo setting, available course data and next steps. Fees are displayed as stored with their currency when positive. Confirm amounts and active listings before release. |
| 2.5, 3.1–3.4, 3.6 | Shared public colors, font scale, spacing, buttons, sign-in shell, vector controls and revised staff copy. |
| 4.2, 4.3 | Sign-in guidance, Analytics anchor with support for old bookmarks, live feedback and keyboard focus. |

## Owner review

The footer uses [Apni Vidya's published contact](https://www.apnividya.in/) and [company profile](https://www.linkedin.com/company/apnividya/). Confirm the support inbox and supply registered company details before adding formal registration information. Check the notices, retention practices, grievance process and guardian verification with the responsible team. A checkbox records a declaration. It does not verify the identity or authority of a guardian. See the [Digital Personal Data Protection Act, 2023](https://www.meity.gov.in/static/uploads/2024/02/Digital-Personal-Data-Protection-Act-2023.pdf).

## Local checks

- Backend packages use `npm test` and `npm run test:auth`. The integration suite uses PGlite and simulated mail.
- Frontend checks use `npm run build`, followed by `node tests/public.cjs` with `playwright-core` available on the Node module path and `CHROME_PATH` pointing to Chrome. The browser suite intercepts all requests and checks the built frontend against controlled responses.
