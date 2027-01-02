# CLAUDE.md

## Hard rules

- **No build step, no framework, no dependencies in `package.json`.** Classic scripts.
- **CSP stays strict:** no inline scripts or styles, no `style` attributes (set dynamic styles with
  `el.style.setProperty`), no network. Typed text goes in with `textContent`, never `innerHTML`.
- **Storage keys, file formats and URLs are kept.** `js/suite.js` is the data the three tools pass
  to each other.
- WCAG 2.2 AA: full keyboard use, visible focus, works at 320px wide, respects reduced motion.
- **Tests before commits:** `npm test`, then `npm run test:browser`.

## Design rules (the set)

PrereqFlow, OTU Calendar and GPA Tools are one set: three printed sheets from one press.
The full rules are in `areeb-ece/design-overhaul`, `design-briefs/proposals/otu-suite/`.

- **Ink is settled, pencil is not.** A final grade, a completed course and an earned mark are
  solid ink. A grade so far, a projection and an assumption are dashed, italic and grey.
- **Own copy, nothing loaded from elsewhere.** `css/suite.css`, `js/suite-ui.js`, `js/theme.js`,
  `js/suite.js` and the two fonts in `assets/fonts/` are byte-identical in the three repos:
  change one, copy it to the other two. The site never loads `/design/`.
- **Tokens only.** Colours, sizes, spacing and durations come from the tokens in
  `css/suite.css` (repeated as fallbacks at the top of `css/style.css`).
- **One typeface, Roboto Serif, at the tool's own width.** No code face. Nothing is set in
  capitals or small capitals. Arrows, ticks and chevrons are inline SVG.
- **Square sheets.** 2 px radius, no shadows; layers are separated by an ink rule.
- **Light and dark:** `localStorage` `design.settings` is shared by every site. Write only its
  `theme` field, as `"light"` or `"dark"`, and only when the switch is pressed. With no saved
  choice, follow the system.
- **Say a fact once per screen,** where it's used. Don't explain an obvious control. What a
  shape shows instead of a word is still spoken.
- **No disabled buttons, no hover-only facts, one main button per screen.** A button that can't
  act yet says what's missing and goes there.
- **Every change to saved work has Undo,** with no timer, and `Ctrl Z` outside a text field.
- **The same words in all three:** `MATH 1020U`, `Winter 2027`, `Year 1 Sem 2`, `A−` with a real
  minus (stored data keeps `A-`). A final F is the correcting-pen red; an F so far never is.
  Words not to use: available, locked, left, secured, excluded, in progress, tier.
- Motion: `--fast` for hover, `--move` for anything that changes place, none with reduced motion.

### OTU Calendar's own

- **A printer's proof.** Flat colour blocks with large times, crop marks, and red numbered queries
  that mark the place on the sheet and the matching question beside it.
- **What's shown is what's in the file.** The grid, the strip of weeks, the counts and the `.ics`
  all read from one list of events.
- **No Download while a question is open.** Every question can be settled in one press.
- Colour is for courses only, from `--c0` to `--c7`; a course keeps its colour. Red belongs to
  queries and errors. The code is always on the block.

## Display rules

No inferable bloat in the UI or in exports (image, SVG, PDF, print, text). Displayed
text is bloat if any of these apply:

1. **Inferable from the view:** it restates what the viewer can already see or count on
   the same screen or export (totals of visible cards, per-column counts, "7 to go" next
   to a list of those 7).
2. **Not about this view:** it describes data that isn't shown (whole-sheet totals on an
   export of the goal path). Any number that stays is computed from exactly what that
   view displays.
3. **Trivia:** it doesn't help the user decide or do anything (link, card or machine
   counts, layout mode, generation dates and timestamps).
4. **Raw internal format:** an internal code where a human label exists ("1-1" →
   "Year 1 Sem 1", "202701" → "Winter 2027").
5. **Duplicate:** the same fact twice on one view. Keep the one in the most useful place.

Test for every candidate: given what's still visible, would the user lose anything they
need if it were gone? If not, leave it out.

Keep: legends and keys, a status label that is the only non-colour cue for that status,
titles, and any fact the user needs that appears nowhere else on the view. Useful text
in the wrong place gets moved, not deleted.
