# International curricula

These files hold the structure of the seven international curricula taught in Ghanaian international schools, plus two programmes matching the GES SHS technical (TVET) and STEM electives. Each file goes subject, then strand, then sub-strand or topic. Content is written against this structure, in the same way it is written against the NaCCA standards in [`../standards`](../standards).

Start with [`index.json`](index.json). It lists every file, how reliable each one is, and how each curriculum's classes match GES classes by age.

| Curriculum | Folder | Files | How it was produced |
|---|---|---|---|
| Cambridge International (Early Years to A Level) | `cambridge/` | 109 | IGCSE and A Level are extracted from the syllabuses for 2027 exams. Primary and Lower Secondary frameworks are only available to Cambridge schools, so those files hold strands from the public pages, plus sub-strands we wrote for 5 subjects. |
| National Curriculum in England (EYFS to KS4) | `england/` | 24 | Extracted from GOV.UK. Statements are kept word for word under the Open Government Licence. |
| Pearson Edexcel International GCSE and International A Level | `pearson/` | 42 | Extracted from the specifications. |
| American | `us/` | 45 | Common Core Maths and ELA, NGSS and C3 come from the Common Standards Project API. AP units and topics come from each course's Course and Exam Description. |
| International Baccalaureate (PYP, MYP, DP, CP) | `ib/` | 42 | **Written from knowledge, not extracted.** ibo.org refuses automated downloads, and IB guides are issued only to IB schools. |
| French national curriculum (cycles 1–4, lycée) | `france/` | 37 | **Written from knowledge, not extracted.** The ministry sites refuse automated requests. Headings are kept in French, each with an English gloss. |
| Montessori (toddler, Children's House 3–6, Elementary 6–12, adolescent) | `montessori/` | 20 | **Written from knowledge, not extracted.** Montessori has no public syllabus; its curriculum is held in AMI/AMS training albums. Children's House is the level most Ghanaian "Montessori" schools actually run. |
| Pearson BTEC International Level 2 and 3 (TVET) | `btec/` | 28 | Unit titles are extracted from each sector's specification. Each file is the sector's whole unit bank, so check the specification for which units each qualification size requires. |
| Project Lead The Way (STEM) | `pltw/` | 17 | Unit and lesson titles, with pacing, are extracted from each course outline. Covers the Engineering, Biomedical Science and Computer Science pathways. |

[`stem_tvet_map.json`](stem_tvet_map.json) links each GES SHS STEM and technical elective (Aviation & Aerospace, Biomedical Science, Engineering, Manufacturing, Robotics, the Applied Technology branches and others) to its closest international counterparts. The mapping is ours, not a publisher's. Ghana's own CTVET competency-based qualifications are national, so they belong with the GES standards, not here.

## How reliable each file is

Every file has an `extraction_status`; `index.json` explains each value. In short:

- `checked_against_source` and `machine_extracted_unreviewed` come from the publisher's own document. The second has not yet been checked by a person.
- `public_page_only`, `subject_listed_only` and `course_listed_only` are incomplete. They need filling in from the full document.
- `public_page_plus_authored_unverified` and `authored_from_knowledge_unverified` were written by us. Each carries a `confidence` value (high, medium or low). **Check these against a partner school's copy of the guide or programme before writing content against them.**

## What is kept, and why

Copyright differs by publisher, so each file records its own `source.licence` and states what was kept in its `kept` field:

- **England (OGL) and Common Core (CCSS public licence):** statements are kept word for word. Show the `source.attribution` line wherever they are displayed.
- **Cambridge, Pearson (including BTEC), AP, PLTW, NGSS, C3 and IB:** only headings and codes are kept. Learning objectives are not copied, so write original content against the codes.
- **France:** only headings are kept.

## Regenerating

Run these from this folder. Downloaded pages and PDFs are cached in `backend/k12-sources/INTERNATIONAL/`, which is not committed, so reruns are quick and work offline after the first run.

```sh
node collect-cambridge.cjs
node collect-england.cjs
node collect-pearson.cjs
node collect-us.cjs            # or: node collect-us.cjs ccss ngss c3 ap
node author-ib.cjs             # edit the data in this script to correct the IB files
node author-france.cjs         # likewise for France
node author-montessori.cjs     # likewise for Montessori
node collect-tvet-stem.cjs     # BTEC, PLTW and the STEM/TVET map (or: btec | pltw | map)
node build-index.cjs           # always last
```

PDF extraction needs `pdftotext` (Poppler) on the PATH. Cambridge corrections go in `cambridge/overrides.json`, not in the generated files, because a rerun overwrites them.

## Known gaps

- **Cambridge:** Islamiyat (0493) extracted nothing and needs filling in by hand. English, Art, Music and some language syllabuses only list their exam papers, because they are built around skills. Physical Science (0652) and Business Studies (0450) are left out because neither has a syllabus covering 2027.
- **Pearson Edexcel:** 43 sub-topic titles are flagged as possibly cut off. International GCSE German and International A Level Law are missing, because their pages link no specification.
- **AP:** 16 courses have no topic list: the art portfolios, English Language, African American Studies, Seminar, Business with Personal Finance, Cybersecurity, and the language courses, which are organised by theme. 15 topic titles are flagged for checking. Latin comes from the shorter Course at a Glance.
- **IB:** Design technology, Sports, exercise and health science, Global politics, Philosophy, Visual arts, Theatre and Film list only the subject, because their guides are changing. The MYP prescribes no content, so its files hold the criteria and concepts.
- **France:** cycles 1–3 French and Mathematics have new programmes being phased in from September 2025. Lycée history and geography lists only the subject.
- **BTEC International:** Level 3 Production Arts has no units yet, because its specification uses a layout the parser can't read. The other Level 3 creative sectors (Art and Design, Creative Media, Music, Performing Arts) use modules with coded assessment units, and a few of those codes may be missing (for example Music A1). None of these sectors map to a GES STEM or technical elective.
- **PLTW:** the shared High School Capstone has no fixed units, since it is an open project course.
- **Montessori:** schools differ a lot, especially above age 6. Most Ghanaian "Montessori" schools follow GES or Cambridge from B1, so check which levels a partner school really runs. The adolescent level (Erdkinder) is rare and has low confidence.
- **England:** a revised National Curriculum takes effect in 2028. Rerun `collect-england.cjs` once it is published.
- **Class ladders:** matched to GES by age, so they are approximate. The example schools in `index.json` must be confirmed before they are named anywhere public.
