# Apni Vidya examination workspace

Read [the setup and test guide](../OMR.md) before starting. Use the existing API and PostgreSQL installation. Keep local credentials outside source control.

1. In the backend folder run `npm ci`, verify the database target, take a backup and run `npm run migrate` before `npm start`.
2. In this folder run `npm ci`. For a local proxy set VITE_API_URL to /api and VITE_BACKEND_URL to the backend origin, then use `npm run dev`.
3. Open the displayed URL and sign in. An institute administrator creates the institute, teachers, batches and students. Link guardians after the students exist.
4. Open **Tests** to launch an online assessment or an offline OMR exam. Use **Reports** for weekly summaries and **Academic trends** for comparisons.
5. Run `npm run build` with the deployment environment. Serve all files in dist including the worker and OCR assets. Use HTTPS for smartphone cameras.

See the [illustrated walkthrough](../Apni_Vidya_User_Journey_and_Demo_Manual.pdf) for all roles.
