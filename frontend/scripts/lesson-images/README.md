# Lesson diagrams

Hand-built SVG diagrams for lesson pages. Each picture is drawn for one
**level band** with `kit.cjs`, so it reads well for that class and on a
phone. A picture is `{ "image_url", "alt", "caption" }`, and where it goes depends on the lesson type:

- **B1–SHS lessons:** `lesson.chunks[i].illustration`, shown on that reading page.
- **KG lessons:** `lesson.story_illustration` (shown under “Our story”) and
  `lesson.activities[i].illustration` (shown at the top of that activity).
  Tapping a KG picture reads its caption aloud, so keep KG captions short and
  speakable. No letters spelled out with hyphens; a TTS voice reads those badly.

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
