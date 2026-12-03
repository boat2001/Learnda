# K12 content: parallel sessions

Remaining K12 content is split into work packages so several Claude Code sessions can write it at once. Each package owns different class/subject pairs, so no two sessions write the same draft or import the same subject. Status on 2026-12-03: 1551 / 3061 topics done (M1–M8 done; SHS M9–M12 not started; M13 blocked).

To start a session, open a new Claude Code session in `D:\Projects\learnda` and send:

> Read `curriculum/content-sessions.md` and do package **P<n>**. Continue till every topic in the package is ingested, imported and published.

## Rules for every session

**Scope.** Only touch topics whose id starts with a prefix listed in your package. Never run `import_k12_drafts.js` for a class/subject outside your package. Do not edit files in `backend/src`, `curriculum/topic-map.json` or another package's drafts.

**Licensing.** Do not reproduce WAEC/BECE/WASSCE papers or NaCCA/MoE curriculum documents. Questions, songs, poems, stories and passages are original, exam-style and set in Ghanaian contexts. Do not copy indicator wording into objectives (the validator flags it).

**List your topics.** Run from `backend/`. Replace `b5_english` with your prefix:

```
node -e "const m=require('../curriculum/topic-map.json');const walk=(o,f)=>{if(Array.isArray(o))o.forEach(x=>walk(x,f));else if(o&&typeof o==='object'){f(o);Object.values(o).forEach(v=>walk(v,f));}};const seen=new Set();walk(m,o=>{if(typeof o.id==='string'&&o.id.startsWith('b5_english')&&o.indicator_codes&&!seen.has(o.id)){seen.add(o.id);console.log('##',o.id,o.title);o.indicator_codes.forEach((c,i)=>console.log('  ',c,'-',(o.learning_objectives[i]||'').slice(0,120)));}});"
```

Skip topics that already have a draft in `backend/content-drafts/k12/<LEVEL>/<subject>/<CLASS>/<topic_id>.json`.

**Write each topic** as JSON in your own session scratchpad (not a shared folder). Use this shape:

- `lesson`:
  - `title`, `description`
  - `objectives`: 3 or more
  - `chunks`: 3–5, each `{heading, paragraphs: [html]}`
  - `key_terms`: 3–8, each `{term, meaning}`
  - `summary_points`: 3–6
  - `exercises`: 4–6
- `practice` (none in Kindergarten): `title`, `description` and `questions`.
  - 8–12 questions.
  - Each question has `type`, `prompt`, `options`, `answer`, `explanation`, `difficulty`, `keywords` and `indicator_code`.
- `arena`: 6–10 items. Each has the question fields plus:
  - `round`: one of `general`, `speed`, `true_false`, `problem`
  - `time_limit_seconds`

Look at any existing draft in `backend/content-drafts/k12/PRIMARY/english/B4/` as a model.

**Validator rules** (the ingest step rejects anything that breaks them):

- `multiple_choice`: exactly 4 options, the answer is one of them, and no duplicates. Duplicates are compared ignoring case, so options that differ only in capitalisation are rejected.
- `true_false`: options are exactly `["True","False"]`.
- `theory`: at least 2 keywords.
- Every indicator of the topic is tested by at least one practice question. An `indicator_code` that is not in the topic's list is an error. Use `""` only for topics that have no indicators.

**Ingest** each topic from `backend/`:

```
node src/scripts/generate_k12_content.js ingest --topic=<topic_id> --file="<scratchpad>/<topic_id>.json"
```

The output is either `draft <id>`, or `needs_review` with reasons. If it is `needs_review`, fix the JSON and ingest again.

**Import and publish** after each batch, and again at the end, from `backend/`:

```
timeout 580 node src/scripts/import_k12_drafts.js --class=<CLASS> --subject=<slug> --publish
```

Items that were already imported are skipped. If the database is unreachable or times out, run the command again. Content shows on the site only once it is published.

**Do not** run `k12_milestones.js`. Only the coordinating session regenerates `content-milestones.md`, which avoids write conflicts. Do not commit; the user decides when to commit.

**Finish** by reporting how many topics were ingested and published for each class/subject. List any topic you could not complete, and say why.

## Packages

| Package | Milestone | Topic prefixes | Import commands (`--class` / `--subject`) | Topics |
|---|---|---|---|---|
| P1 | M4 | `b5_english_` (12 done; resume at `b5_english_1_10_1`) | B5 / english | 52 left |
| P2 | M4 | `b6_english_` | B6 / english | 66 |
| P3 | M5 | `b4_owop_`, `b5_owop_`, `b6_owop_` | B4, B5, B6 / owop | 71 |
| P4 | M5 | `b4_computing_` … `b6_computing_`, `b4_rme_` … `b6_rme_` | B4–B6 / computing, rme | 69 |
| P5 | M5 | `b4_french_` … `b6_french_`, `b4_history_` … `b6_history_` | B4–B6 / french, history | 76 |
| P6 | M5 | `b4_creative_arts_` … `b6_creative_arts_` | B4–B6 / creative_arts | 42 |
| P7 | M6 | `b1_english_` … `b3_english_` | B1–B3 / english | 105 |
| P8 | M6 | `b1_mathematics_` … `b3_mathematics_`, `b1_science_` … `b3_science_` | B1–B3 / mathematics, science | 111 |
| P9 | M7 | B1–B3 owop, creative_arts, history, rme, computing, french | B1–B3 / those slugs | 147 |
| P10 | M8 | `kg1_`, `kg2_` (lessons and Arena only, no practice) | KG1, KG2 (or `--level=KINDERGARTEN`) | 56 |
| P11 | M9 | SHS mathematics, english, general_science, social_studies | SHS1–SHS3 / those slugs | 149 |
| P12 | M10 | SHS additional_mathematics, biology, chemistry, physics | SHS1–SHS3 / those slugs | about half of 272 |
| P13 | M10 | SHS agricultural_science, agriculture, computing, ict | SHS1–SHS3 / those slugs | about half of 272 |
| P14 | M11 | SHS economics, geography, government, history, religious_studies | SHS1–SHS3 / those slugs | about half of 224 |
| P15 | M11 | SHS rme, literature_in_english, business_studies, business_management, accounting | SHS1–SHS3 / those slugs | about half of 224 |
| P16 | M12 | SHS robotics, engineering, aviation_aerospace, biomedical_science, manufacturing, all applied_technology* slugs | SHS1–SHS3 / those slugs | part of 579 |
| P17 | M12 | SHS design_communication_technology, home_economics, art_design_foundation, art_design_studio, performing_arts | SHS1–SHS3 / those slugs | part of 579 |
| P18 | M12 | SHS peh_core, peh_elective, french, arabic | SHS1–SHS3 / those slugs | part of 579 |

M13 (Ghanaian languages) stays blocked until the user picks the languages and confirms each orthography.

**Topic prefixes.** Check the exact id prefix for each subject with the list command before you start; some slugs differ from their display names. For example, SHS ids start with `shs1_`, `shs2_` or `shs3_` (check in the topic map). If a subject in your package has no topics, say so in your report and move on.

Run the packages in any order. Upper Primary (P1–P6) finishes M4 and M5 first, so start those sessions earliest if you are not running them all at once.
