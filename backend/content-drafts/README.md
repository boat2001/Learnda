# Editable lesson sources

K–12 lessons live in `k12/<level group>/<subject>/<class>/<topic ID>.json`.
For example, `k12/PRIMARY/mathematics/B6/b6_mathematics_4_2_2.json`.
The database serves the app; changing a JSON file takes effect after importing it.

Edit `generated.lesson` for the title, objectives, teaching chunks, examples,
exercises and summary. Kindergarten lessons use activities instead of chunks.
Keep `topic_id`, `kind`, `context` and source references stable. A topic bundle
also contains `generated.practice` and `generated.arena` for its related questions.

Validate all sources from the repository root without a database connection:

```sh
npm run lessons:check --prefix backend
node backend/src/scripts/check_lesson_sources.js --topic=b6_mathematics_4_2_2
```

Preview a single lesson update, then apply it to the configured database:

```sh
node backend/src/scripts/import_k12_drafts.js --topic=b6_mathematics_4_2_2 --lessons-only --force --dry-run
node backend/src/scripts/import_k12_drafts.js --topic=b6_mathematics_4_2_2 --lessons-only --force
```

Existing lesson IDs, review status, publication dates and learner progress remain
intact. Omit `--lessons-only` to also synchronize practice and Arena questions.
New lessons stay pending unless `--publish` is supplied. `--class=B6` and
`--subject=mathematics` filter larger batches. Without `--force`, existing topics
are skipped.

The importer loads the backend's configured environment files. Confirm the target
database before applying changes; `BACKEND_ENV_FILE` selects a particular file.
The source checker verifies parsing, topic identity and conversion to app records;
it does not replace editorial review or fact checking.

Audit on 2026-12-05: all 1,780 lessons in the configured database referenced an
existing source file; 1,800 source files were present, including drafts.
