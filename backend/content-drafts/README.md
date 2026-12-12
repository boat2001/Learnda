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

## Kindergarten teaching flow

KG1 and KG2 now begin with an authored `story_opening` and `teaching` before
adult-led play. KG1 has one concrete explanation; KG2 adds a reason or comparison.
`home_connection` ends the lesson with a practical way to use the idea. The
player reads these sections aloud and keeps KG free of scored lesson questions.
Existing activities, topic IDs, curriculum references and Arena content remain
in the source bundles. Adults demonstrate before inviting a child's response.

The authored story bank is `src/scripts/k12_content/kg_story_starters.js`.
After editing it, rebuild the 56 KG source lessons with:

```sh
node backend/src/scripts/refresh_kg_stories.js --apply
node backend/src/scripts/check_lesson_sources.js --class=KG1
node backend/src/scripts/check_lesson_sources.js --class=KG2
```

Import with `--level=KINDERGARTEN --lessons-only --force` to update lessons
without replacing practice or Arena content. Preview with `--dry-run` first.

## Basic 1 expansion

All 146 B1 topics now have their own opening scene, worked explanation and
everyday follow-through. The core curriculum material remains between those
sections. New explanations use short paragraphs that the player can reveal
separately. School lessons finish teaching before scored checks begin.

The authored banks are `src/scripts/k12_content/b1_*_stories.js`.
Rebuild them with `node backend/src/scripts/refresh_b1_stories.js --apply`,
then validate with `node backend/src/scripts/check_lesson_sources.js --class=B1`.
The update is repeatable and refuses to run if a topic has no authored entry.
Use the existing importer with `--class=B1 --lessons-only --force --dry-run`
before applying. Lesson IDs, publication status and progress are retained.

Specific corrections are recorded in `b1_editorial_fixes.js`, including safer
skin-health and food-storage explanations, inclusive family roles, the 2-cedi
coin, and the history of the coastal castles. Supporting checks include the
[NHS ringworm guidance](https://www.nhs.uk/conditions/ringworm/),
[NHS scabies guidance](https://www.nhs.uk/conditions/scabies/),
[WHO food safety guidance](https://www.who.int/docs/default-source/food-safety/five-keys-to-safer-food-poster/5keys-en.pdf),
[Bank of Ghana coin notice](https://www.bog.gov.gh/wp-content/uploads/2026/07/Notice-No.23-BOG-SEC-GOV-2026-REJECTION-OF-GHANA-CEDI-COINS.pdf),
and [UNESCO's coastal forts and castles record](https://whc.unesco.org/en/list/34).
Related question corrections cover the skin-health wording, the seven coin
values, an explicitly segmented syllable example, and a food-storage Arena
question. A lessons-only import does not apply those separate question changes.

## Continuing through school classes

Reviewed classes now include B2 (148 topics) and B3 (163 topics). Their authored banks use the same
story, guided explanation and everyday-use sequence, with short paragraphs.
Recaps are first-person reflections: actions use “I will…”, skills may use
“I can…”, and facts use knowledge statements. The player also adapts older
English recap instructions into learner voice without changing factual meaning.
New topic generation follows the same first-person recap guidance.

```sh
node backend/src/scripts/refresh_school_stories.js --class=B2 --apply
node backend/src/scripts/check_lesson_sources.js --class=B2
node backend/src/scripts/apply_reviewed_class.js --class=B2
node backend/src/scripts/apply_reviewed_class.js --class=B2 --apply
```

The class application command previews by default. It refuses missing or
duplicate database topics and unreviewed sources. Applying saves an immutable
content backup under `backend/tmp/lesson-editorial`, performs updates in one
transaction, detects concurrent content changes and verifies the final records.
It retains IDs, owners, publication state and unrelated metadata; it never
creates/deletes lessons or writes learner progress. Only explicitly reviewed
related question topics are updated, preserving their item IDs.

Remaining classes require their own authored topic banks. There is deliberately
no generic text fallback for a topic that has not been written and reviewed.

The B3 pass also checks health terminology, food handling and personal-safety
wording against the cited sources in `b3_editorial_fixes.js`. Its 652 scored
lesson questions follow all teaching pages in the current player sequence.
First-person recaps are preserved during import. The class transaction reports
under `backend/tmp/lesson-editorial` record the backup and verification results.

Audit on 2026-12-05: all 1,780 lessons in the configured database referenced an
existing source file; 1,800 source files were present, including drafts.
