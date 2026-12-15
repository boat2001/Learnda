# Lesson diagrams

Hand-built SVG diagrams for lesson pages. Each picture is drawn for one
**level band** with `kit.cjs`, so it reads well for that class and on a
phone. A picture is `{ "image_url", "alt", "caption" }`, and where it goes depends on the lesson type:

- **B1–SHS lessons:** `lesson.chunks[i].illustration`, shown on that reading page.
- **KG lessons:** picture *stacks* the child swipes through:
  `lesson.story_illustrations` (under “Our story”), `lesson.activities[i].illustrations`
  (top of that activity) and `lesson.home_illustrations` (“Try it in your day”, finish page).
  Put the drawing first, then real photos. Tapping a KG picture reads its caption aloud, so keep
  KG captions short and speakable. No letters spelled out with hyphens; a TTS voice reads those badly.

## Real photos

Any lesson, any class: school pages take `chunks[i].illustrations` (photos shown after the page's
drawing or code-drawn figure); KG takes the stacks above. Two steps, with a person or Claude looking in between:

```
node scripts/lesson-images/photos/search.cjs <plan.json> <outDir>   # contact sheet per lesson: rows A, B, … numbered A1…
# look at every sheet; pick by eye; write alt + caption from what the photo actually shows
node scripts/lesson-images/photos/add.cjs <picks.json>              # licence-checks, downloads, credits, attaches
```

**Many lessons at once (attach first, review after).** This is the usual way now:

```
node scripts/lesson-images/photos/auto.cjs <plan.txt> [more…]   # searches, licence-checks, attaches, copies for review
node scripts/lesson-images/photos/review.cjs                     # Documents/learnda-photo-review/index.html + photos.csv
node scripts/lesson-images/photos/fix.cjs remove P0012 P0040     # after review: take photos out
node scripts/lesson-images/photos/fix.cjs swap P0012             # …or use the next of its 3 spares
node scripts/lesson-images/photos/fix.cjs search P0012 "words"   # …or search again with other words
node scripts/lesson-images/photos/fix.cjs caption P0012 "Text"
```

A plan line is `topic_id: Caption | Caption=search words | Caption@2` (see the top of `auto.cjs`). It searches
Wikimedia Commons first (licence read from Commons itself), then Openverse photo sources (licence confirmed on the photo's
page). Most of the search words must appear in the photo's title or categories, and a list of unsafe and
not-a-photo words (violence, nudity, paintings, maps, stamps…) is always filtered out. Each photo gets an ID in
`photos/manifest.json` with 3 spares. The review page marks bad photos by tapping and copies their IDs.
Openverse allows 1,000 searches a day without an account. Commons sometimes says "busy", and the script retries.
Religious leaders: places of worship only, never pictures of the leaders themselves.

`add.cjs` refuses a photo unless its licence is CC BY, CC0 or public domain, both in Openverse **and** on the photo's
own page. Deleted photos (404) and sites that block checks (iNaturalist returns 403) are skipped. Captions follow
the class's band: short and speakable for KG and B1–B3, more explanatory for JHS.
Preview a lesson at `http://localhost:5180/learn/lesson/draft-<topic_id>` while `npm run dev` is running.
(`photos-kg1-all-around-us-6-5.cjs` was the first, hand-written version for Parts of a Plant.)

Things that came up in vetting and are always rejected: violent or threatening images (searches for
"machete" return many), food that is a slaughtered pet or farm animal shown to young children, poisonous plants
shown as "fruit", birds' eggs or other look-alikes shown as the thing named, stamps, posters and artworks (the
photo may be free but the artwork in it may not), and religious stained glass for an unrelated idea.

- **Licences:** only public domain, CC0 or CC BY. No NC, because Learnda has paid supporters. No SA or ND, because we crop and re-encode.
  Check the licence on the photo's own page before use, because the Openverse index can be out of date.
- **Files:** store each photo locally as WebP, 800px wide and under 100 KB. Don't link to the original site, so it works offline.
- **Credits:** give each photo `credit` (“Title” by Creator, CC BY 2.0), `credit_url` (its page) and `license_url`.
  The credit shows in small text under the photo. The links are listed under “Picture credits (for grown-ups)” on the
  KG finish page, so a child can't tap out of the app.
- **What to show:** nothing harmful dressed up as food (no black-nightshade berries as “fruit”). Avoid clearly
  identifiable children's faces. Prefer Ghana or West Africa.

```
node scripts/lesson-images/jhs1-mathematics-2-3-1.cjs   # a lesson's diagrams → public/lesson-images/k12/…
node scripts/lesson-images/kg1-all-around-us-6-5.cjs    # KG pilot: Parts of a Plant
node scripts/lesson-images/level-samples.cjs            # one idea drawn for every band → samples/
```

## Level bands

On a phone the lesson figure is about 320px wide, so a canvas `W` wide is shown
at `320 / W` scale. Each band's minimum text size keeps labels at 12px or more
there. `kit.text()` refuses anything smaller.

| Band | Classes | Canvas | Min text | What goes in the picture |
|---|---|---|---|---|
| `kg` | KG1–KG2 | 480 | 30 | Real, familiar objects (mangoes, stones). Numerals to 10 only, no signs. One or two words, said by the picture (“Same!”). |
| `lower_primary` | B1–B3 | 520 | 26 | Objects with the numeral under each group. Only + − = signs. Labels of three words or fewer. |
| `upper_primary` | B4–B6 | 600 | 24 | Objects beside symbols. The unknown is a **? box**, not a letter. One instruction line, e.g. “Take 3 from each side”. |
| `jhs` | JHS1–JHS3 | 640 | 24 | Models (balance, algebra tiles) with letters for unknowns. Numbered steps, a key/legend, the equation written beside the model. |
| `shs` | SHS1–SHS3 | 640 | 22 | Abstract representations: axes, graphs, notation, coordinates. Exact values called out. |

See `samples/` for the same idea (“both sides are equal”) drawn for every band.

## Layout rules

- One idea per picture. When there are steps, stack them top to bottom with a numbered badge. Don't put them side by side, because rows become too small on a phone.
- Line things up on a grid. Matching parts share an x position from row to row: the left tiles start at the same x, the `=` sits in one column, and the right side starts at the same x.
- Write the equation in words or symbols next to the model, so the picture and the lesson text can be matched.
- Put the colour key at the bottom, under a dashed rule.
- Keep the same meaning for each colour in every picture: green = unknown (x, bag, x-tile), orange = counters/ones, yellow = +1 tiles and the answer box, red = −1, blue = something we added or the scale.
- The cream paper background is part of the file, because an `<img>` SVG can't follow the app's dark theme.
- Web fonts don't load inside `<img>`, so text falls back to Segoe UI or Roboto. Leave room around labels.
- Every file has a `<title>`. The draft's `alt` describes what the picture shows, step by step, for screen readers.
