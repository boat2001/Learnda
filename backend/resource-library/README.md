# Local resource library

The category folders contain the actual downloaded PDFs, with readable names:

- `past-questions/BECE|WASSCE|SSSCE/<subject>/<year>/`
- `marking-schemes/` and `worked-solutions/`
- `sample-questions/`
- `syllabuses/<level>/<subject>/`
- `learning-materials/<level>/<subject>/`
- `guides/teaching/` and `guides/examiner-reports/`
- `quarantine/` for PDFs that failed the audit and cannot be downloaded in the app

Example: `past-questions/WASSCE/Core Mathematics/2017/WASSCE - Core Mathematics - 2017 - November - Paper 2.pdf`.
Identical PDFs share one physical file. A short checksum suffix distinguishes
different documents when their readable filenames would otherwise collide.

`manifest.json` maps resource titles and catalogue IDs to these PDFs and records
their subjects, classes, years, original sources, file sizes and checksums. It
also records unsuccessful downloads; those records have no local PDF and are
not shown on the resource page.

`audit-report.json` records checksum, size, PDF structure and cover-text checks
for every saved PDF. `organisation-report.json` records path and category
changes. Image scans are marked for visual review. `metadata-overrides.json`
preserves corrections confirmed by inspecting the actual document.

Run `npm run resources:download --prefix backend` from the repository root to
resume downloading. Publisher download limits remain in effect.
After adding files, run the PDF audit and `npm run resources:organise --prefix backend`.

For the later server transfer, copy this entire directory, including the
manifest, to the same location beside the backend's `src` directory. The
backend serves saved PDFs through `/api/resources/catalog/:id/download` after
checking the learner's class and subjects. Uploading to external storage is a
separate step and has not been performed.
