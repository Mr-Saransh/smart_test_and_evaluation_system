# Apni Vidya 2.0 examination release

27 December 2026 · Local implementation and verification

[Illustrated PDF guide](Apni_Vidya_User_Journey_and_Demo_Manual.pdf) · [Editable Word guide](Apni_Vidya_User_Journey_and_Demo_Manual.docx) · [Installation, OMR workflow and recovery](OMR.md)

## What changed

The application retains React and Vite, Express, PostgreSQL, existing authentication, institute subscriptions, batch and user administration, question import, the online test player, reports and leaderboards. Both exam formats use the same roster and published performance records. The existing OMR work was present when this restructuring began. The role cleanup and verification were applied to the integrated codebase.

- Frontend changes cover AppRouter, DashboardLayout, navigation constants, the landing and login screens, the five role dashboards, Tests, Batches, Reports, Notifications, Leaderboard and the public portfolio. Old module implementations, direct navigation and obsolete browser bundles were removed.
- Staff dashboards read assigned active batches, upcoming tests, publication and scan activity. Student and parent views use published results, ranks, strengths, revision topics and per-question reports. Super Admin search and CSV use six-digit IDs. The user monitor switches from a table to stacked details at narrow widths.
- Backend changes cover server registration, dashboard and exam controllers, staff access checks, batch faculty, notifications, weekly and scheduled personal reports. Obsolete API groups and reminder actions no longer have handlers. The payment routes used for institute subscriptions and batch capacity remain separate. Withdrawn API paths return 404. The React application handles unknown paths with Page Not Found.
- The checked-in backend public directory is refreshed from a single-port build with /api. Separate frontend deployments keep their existing VITE_API_URL. Serve the complete build including assets and omr-ocr.

## Rollout

Back up the intended database and test recovery first. Run npm ci in each package using the lockfiles. Run npm run migrate from the backend before deploying the API. Keep JWT_SECRET stable and finish pending scan queues before any deployment. Set FRONTEND_URL to the exact permitted browser origins including any nonstandard port. A comma-separated list is supported. Test the app over HTTPS for camera use.

Migrations 018–020 cover identity, offline exams and device sessions. Migration 021_batch_faculty copies existing additional assignments without removing historical rows or changing the primary teacher. Review these permissions under Batches → Edit Batch after upgrading. Keep the historical migration chain. No production migration or deployment was performed.

GET /api/dashboard/admin/:institute_id and /api/dashboard/teacher/:institute_id return batches and exams. Student and parent summaries include upcoming paper dates. GET /api/batches/details/:id includes additional_teachers. PUT /api/batches/:id accepts an optional list of same-institute teacher IDs. Omitting the list preserves existing assignments. The online exam form now exposes opening and closing times. The closing time stops new starts. The timer for the active attempt remains in the existing browser player. See OMR.md for the complete exam API and operating requirements.

## Checks run locally

- All 57 Jest tests in six suites passed. The database workflow in scripts/check_omr.js passed login with email and institute ID, scoped access, secondary teacher assignment and revocation, billing summary authorization, import validation, grading, absence, publication, regrading, rankings and online submission. It also checks that a future exam rejects early attempts.
- Migration 021 was verified on isolated PostgreSQL. Repeating the assignment copy in a rolled-back test left one new association and retained the source row. The migration runner reported all 21 applied on a repeat run.
- tests/examination-portals.cjs passed for all five roles at eleven widths from 320 to 1920 CSS pixels. Browser checks covered the packaged application as well as Vite. The user monitor table, filters, mobile cards, account forms and institute actions were checked separately.
- tests/omr.cjs passed document extraction and generated paper, key and recognition checks. Computer-generated test pages exercised perspective, rotation, shadow, faint marks, blanks, doubles, erasure, wrong QR and missing markers. The manual's score examples were entered through the manual grading workflow on a separate local sample.
- The production frontend and same-origin single-port builds passed. Word and PDF guides each have 26 pages. The local demo contains a separate ready Number sense exam, 12 items and four sets. Access the private seed file outside the repository for credentials. Never put passwords in the guide or a deployment.

## Before live use

Verify actual printer alignment, multi-page paper handling, camera permissions, camera switching and torch on intended handsets, low-memory devices and representative scanner files. Hand-check results against the physical sheets. Check mail and messaging delivery with authorized recipients, test subscription checkout in the appropriate payment environment, verify hosting capacity and confirm backups. These external tests and the live rollout remain outstanding. No new hosted service is required. OCR can make mistakes, especially with mathematical notation. Review imported content. The separate OMR guide PDF was unavailable during implementation.
