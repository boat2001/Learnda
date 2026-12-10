# Learnda

Learnda is a class-based learning platform with lessons, practice, resources,
study groups, and community features.

## Local development

Install dependencies with `npm ci`, `npm ci --prefix frontend`, and
`npm ci --prefix backend`. Copy each application's `.env.development.example`
to `.env.development.local` and configure its values.

Run `npm run dev` for the frontend and `npm run dev --prefix backend` for the API.

## Deployment

Import this repository into Vercel as two projects:

- Frontend: root directory `frontend`, Vite framework, build `npm run build`,
  output directory `dist`. Set `VITE_API_BASE_URL=/api` and `VITE_SITE_URL` to
  the deployed frontend URL. Configure `VITE_GOOGLE_CLIENT_ID` if using Google
  sign-in.
- Backend: root directory `backend`, Express framework. Configure private
  environment variables using `backend/.env.production.example` as a guide.
  Set `APP_PUBLIC_URL` and `CORS_ORIGIN` to the deployed frontend URL. Use a
  hosted PostgreSQL database, `DATABASE_SSL=true`, and `DB_SYNC=none`.

The frontend's `/api` rewrite must point to the deployed backend's `/api`
path. Cloudflare R2 is required for persistent uploads on Vercel. Email and
SMS providers must be configured for verification messages.

Never commit local environment files or credentials.

## Verification

Run `npm run build` and `npm test --prefix backend`.

## Resource catalogue

Past Questions (`/past-questions`) opens on exam papers; marking schemes,
answers and sample questions have their own tabs. Files & Resources (`/files`)
contains syllabuses, learning materials, notes and guides. Existing `/resources`
links redirect to the appropriate page.

Both pages combine uploads with downloaded PDFs organised into category,
exam/level, subject and year folders under `backend/resource-library`. The library manifest records original
sources, SHA-256 hashes, sizes and download failures. Identical PDFs share one
file. The catalogue at `backend/src/data/resource_catalog.json` provides the
class, subject and category metadata. Only locally saved catalogue resources
appear on the page; downloads use the backend's class-scoped endpoint.

Run `npm run resources:collect --prefix backend` to refresh public listings.
With the local syllabus archive present, this also rebuilds those entries from
its manifest. Failed sources retain their previous entries and are reported in
the catalogue's `failures` field. For an offline rebuild of the existing syllabus
index, run `node backend/src/scripts/collect_resource_catalog.js --offline`.

Run `npm run resources:collect-papers --prefix backend` to expand the BECE and
WASSCE catalogue from additional public PDF indexes. Then run
`node backend/src/scripts/download_resource_library.js --new-only` to save newly
found files without retrying a publisher that has already reached its daily
limit. Omit `--new-only` for a later retry of unavailable downloads. Existing
audited files and their metadata corrections are retained during collection.

Run `npm run resources:download --prefix backend` to download available PDFs or
resume an interrupted run. Existing syllabus files are copied from the local
`backend/k12-sources` archive when available. Public paper pages are followed
only when they offer a PDF download; unavailable sources are recorded instead
of saving HTML as a PDF. Copy the entire `backend/resource-library` directory
to the backend server when moving the library. No server upload is performed
by either command.

For a full integrity and structure audit, install PyMuPDF and run
`python backend/src/scripts/audit_resource_library.py`. Run
`npm run resources:organise --prefix backend` after the audit to apply readable
names, category folders and catalogue corrections. PDF bytes are preserved;
invalid files are quarantined. The audit and organisation reports are retained
inside the library. Scanned covers without extractable text are flagged for
visual review, and confirmed source-label corrections live in
`backend/resource-library/metadata-overrides.json`.
For an incremental check of newly downloaded PDFs, append `--new-only` to the
audit command; unchanged, previously audited files retain their earlier results.

## Lesson editing

Lessons are editable JSON files under `backend/content-drafts/k12`.
See [the lesson editing guide](backend/content-drafts/README.md) for validation
and importing a single edited lesson while preserving its ID and learner progress.
Run `npm run lessons:check --prefix backend` to check all sources offline.

## Database preparation

Production requests do not run schema repair or default-data seeding. Run
`npm run db:prepare --prefix backend` against the intended database before the
first deployment or when a release changes the schema, in addition to any release
migrations. `RUN_STARTUP_MAINTENANCE=true` enables the previous startup maintenance
behavior explicitly; keep it disabled on serverless production deployments.
