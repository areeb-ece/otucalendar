# OTU Calendar

Turn an Ontario Tech course schedule into a calendar file (`.ics`) and a clean picture of your week, right in your browser.

**Live:** [areeb-ece.github.io/otucalendar](https://areeb-ece.github.io/otucalendar/)

## Table of Contents

- [About](#about)
- [Screenshots](#screenshots)
- [Features](#features)
- [Technologies](#technologies)
- [Setup](#setup)
- [Usage](#usage)
- [Project Status](#project-status)
- [Credits](#credits)
- [Author](#author)
- [License](#license)

## About

OTU Calendar imports a course schedule from Ontario Tech's Schedule Details page and turns it into a calendar file (`.ics`) for Google, Apple or Outlook Calendar. It shows each week the way the file holds it and asks about what the page leaves out (reading week, holidays, overlaps, classes with no time), then gives you the file. It's a static site with no build step, no framework and no server: your schedule is read and the calendar is built inside your browser tab, and nothing is uploaded. I made it so my classes sit in my calendar apps alongside everything else.

## Screenshots

![Week 1 of Winter 2027 as a printed sheet with crop marks, a strip of every week above it, and four numbered questions beside it](docs/images/screenshot.webp)

## Features

- Import
  - A saved Schedule Details page (`.html` or `.mhtml`), or a `.json` saved here
  - Copy and paste from the page
  - Classes typed by hand, on their own or added to an import
- A week-by-week sheet of exactly what the file contains
- Questions about reading week, statutory holidays, overlapping classes, and classes with no time or no dates, each settled in one press
- Undo for every change
- Export
  - `.ics` for Google, Apple or Outlook Calendar
  - A picture as PNG (up to 6×) or SVG, wide or tall for a phone, light or dark
- Your own wording for each event, and a reminder on every class
- Light and dark
- Runs entirely in the tab: nothing is uploaded

### Privacy

- **No server.** Reading the page, the wording and the `.ics` all happen in the tab.
- **No network.** The page's Content Security Policy includes `connect-src 'none'`, so the page
  can't send data anywhere, even by mistake. Everything it loads is in this repository.
- **No credentials.** You only sign in on the university's own page. OTU Calendar never sees your
  password, cookies or session.
- **Inert parsing.** A saved page is parsed with `DOMParser` into a detached document. Its scripts
  don't run, its images and stylesheets aren't fetched, and its markup is never inserted into the
  page. Only course fields are read from it: code, title, CRN, schedule type, status, meeting
  dates, days, times, building, room and teacher. Your name, student number and any session tokens
  on the page are ignored.
- **Kept in this browser.** For [GPA Tools](https://areeb-ece.github.io/GPATools/) on the same
  site, each imported term's course code, title, CRN and schedule type (no rooms, teachers, dates,
  name or student number), under `otu.schedule.v1`. Untick "Keep these courses for GPA Tools" to
  remove it and stop saving; "Start over" leaves it. Your event wording and the light or dark
  choice are kept too. The schedule itself is kept only if you tick "Keep this schedule here". The
  made-up schedule is never saved.
- A saved schedule page contains your name and student number, so delete it once your calendar is
  made, and sign out of MyOntarioTech.

The browser check (`npm run test:browser`) asserts that importing and exporting makes no request
outside the site's own files.

## Technologies

- JavaScript, HTML, CSS (no framework, no build step); JSON for sample data
- No runtime dependencies (`package.json` lists none); app version 2.0.0
- Font: Roboto Serif (SIL Open Font License 1.1, in `assets/fonts/`)
- Dev/test: Playwright 1.56.1 (installed with `--no-save`, used by CI), Chromium, Node's built-in test runner (`node --test`)
- Node 22 (used by CI) for tests; Python 3 or any static file server to serve the site locally

### How it's put together

```text
index.html                      page and Content Security Policy
css/suite.css                   the set's look: type, colours, buttons, dialogs (same file in all three repos)
css/style.css                   this tool's own: the sheet, the strip of weeks, the questions
js/core.js                      Banner normalization, Toronto time, event wording, .ics write and read
js/importer.js                  saved page (.html / .mhtml), pasted text and JSON → courses
js/proof.js                     the schedule and its answers → the file, the weeks and the questions (pure, no DOM)
js/views.js                     the first visit, the week, the questions and the file
js/dialogs.js                   pasting, adding a class, class details, event wording, the raw file
js/export.js                    the picture: its dialog and its layout
js/image.js                     draws a picture as PNG (canvas) or SVG
js/app.js                       importing, answering, undo, downloads, what's kept in the browser
js/sample.js                    fictional sample (same as samples/sample_schedule.json)
js/suite.js                     the data shared with GPA Tools and PrereqFlow (same file in all three repos)
js/suite-ui.js                  undo, menus, dialogs (same file in all three repos)
js/theme.js                     light or dark, before the page draws (same file in all three repos)
samples/                        fictional sample schedule, saved page and paste
tests/*.test.js                 unit tests (node --test)
tests/browser-check.js          end-to-end check in Chromium (Playwright)
tests/serve.js                  serves the site at /otucalendar/ as GitHub Pages does
```

## Setup

### Prerequisites

- Python 3 (or any static file server) to serve the site locally
- A Chromium-based browser or Firefox (Safari's save formats are a limit, see [Project Status](#project-status))
- Node 22 and Playwright 1.56.1, only to run the tests

### Run locally

```bash
git clone https://github.com/areeb-ece/otucalendar.git
cd otucalendar
python3 -m http.server 8080      # or: npm run serve
# open http://localhost:8080
```

There is no build step. You can also open `index.html` directly from disk; the links to the other
tools only work on the published site.

The live site is at [areeb-ece.github.io/otucalendar](https://areeb-ece.github.io/otucalendar/).
To publish your own copy, turn on GitHub Pages for the repository (Settings → Pages → deploy
from the `main` branch, root folder).

### Tests

```bash
npm test                                      # unit tests, no dependencies
npm i --no-save playwright@1.56.1
npx playwright install chromium
npm run test:browser
```

## Usage

### Getting your schedule in

MyOntarioTech has no export button and no public API, and a third-party site should
never ask for your university password. So the student brings the schedule to the
page instead. There are three ways in. Fictional samples to try are in `samples/`:
`sample_schedule.json`, `saved-schedule-page.example.html` and `schedule-details-paste.example.txt`.

#### [A] Saved schedule page (recommended)

1. Open [My course schedule](https://ssp.mycampus.ca/StudentRegistrationSsb/ssb/registrationHistory/registrationHistory?mepCode=UOIT),
   sign in on the university's page and choose your term.
2. Open **Schedule Details** so the meeting times are on screen.
3. Press <kbd>Ctrl</kbd> <kbd>S</kbd> (<kbd>⌘</kbd> <kbd>S</kbd> on a Mac) and save as
   **Webpage, Complete** or **Webpage, Single File** (Chrome/Edge), or
   **Web Page, complete** (Firefox). Don't pick "HTML only": that saves the page as it
   was before your courses loaded.
4. Drop the `.html` or `.mhtml` file onto OTU Calendar.

#### [B] Copy and paste

On the Schedule Details page press <kbd>Ctrl</kbd> <kbd>A</kbd>, <kbd>Ctrl</kbd> <kbd>C</kbd>
and paste into **Paste its text instead** (on a phone, **Paste the page**). When the clipboard carries the page's
formatting, the highlighted meeting days are read from it. No file is left behind to
delete.

Banner's Schedule Details spell the subject out ("Calculus I | Mathematics 1010U Section
001") and leave the course code to the registration table above them. Each section is
matched to its code, type and status by its CRN, whether you paste the page or save it.
`samples/schedule-details-paste.example.txt` is a fictional paste in that layout.

#### [C] By hand

For a schedule that isn't on Ontario Tech's pages, or a class missing from one: **Type classes by
hand** on the first step, or **Turn a class off, or add one → Add a class** later, which adds to
the schedule that's open. Give each class its code, type, days, times, first and last dates and how
often it repeats (every 1 to 4 weeks). Classes with the same code are one course. A class every 2
weeks or more skips over reading week in its count: one that meets the week before it next meets
two weeks after it.

**More → Save a copy (.json)** keeps the list to load again later. `.json` files saved by OTU
Calendar or by the earlier Python version of this project also load directly. Opening a second file
asks whether to replace the schedule or add to it.

### Check the week

The sheet, the strip of weeks and the totals are all drawn from the generated `.ics` text itself (it
is parsed back), so what you see is what your calendar app will get.

- Change week with the arrows, <kbd>←</kbd> / <kbd>→</kbd>, a swipe on a phone, or the strip.
- Press a day's name to leave it out or put it back. **Leave out another day** also takes typed
  dates: `Mar 26`, `2027-03-26`, `Feb 3 to 5`. A date like `12/10` that can be read two ways is asked about.
- Press a class for its details, its entry in the file, and how often it repeats.
- A lecture is a solid block, every other type a tint. A class that doesn't meet every week has a
  dashed edge and says so.
- On a phone or in a narrow window the week is a list of days.

**Alternating classes.** Banner lists an every-second-week lab as one meeting per date; the page puts
them back together into one class (same section, day and time, even when the room changes).

**The questions.** The file is offered once every question is answered; **Change an answer** reopens one.

- **Reading week.** Banner doesn't mark it, and often still lists lectures in it. When the
  alternating labs give it away, that week is suggested; otherwise the week of Family Day (winter) or
  Thanksgiving (fall), as a guess.
- **Statutory holidays** that fall on a day with classes.
- **Overlapping classes**, wait-listed or dropped courses, and classes with no time or no dates.

### What each event says

| Choice | Title | Notes | Location |
| --- | --- | --- | --- |
| Course and type (default) | `{CourseCode} · {Type}` | `{RoomCodeandNumber}` | empty |
| Course, type and room | `{CourseCode} · {TypeShort}` | `{CourseName}` | `{RoomCodeandNumber}` |
| Everything | `{DefaultTitle}` | `{DefaultDescription}` | `{Location}` |

**Your own wording** can use any of these:

| Placeholder | Meaning |
| --- | --- |
| `{CourseCode}` / `{CourseName}` | e.g. `ELEE 2110U` / course title |
| `{Type}` / `{TypeShort}` | Lecture, Laboratory, Tutorial… / LEC, LAB, TUT, SEM |
| `{RoomCodeandNumber}` / `{RoomNumber}` | e.g. `UA 1350` / room only |
| `{BuildingCode}` / `{BuildingName}` / `{Campus}` | as supplied |
| `{Instructor}` / `{CRN}` / `{Term}` | when supplied |
| `{Days}` / `{StartTime}` / `{EndTime}` | e.g. `Mon/Wed`, `15:10`, `16:30` |
| `{StartDate}` / `{EndDate}` | first and last dates of the meeting pattern |
| `{Location}` | the full original location |
| `{DefaultTitle}` / `{DefaultDescription}` | the original detailed text |

Placeholder names are case-insensitive. Use `{{` and `}}` for literal braces. Empty notes or an empty
location leave that field out. The wording is remembered in this browser.

### Save a picture

Whole term, one week or every week; wide, or tall for a phone's lock screen; light or dark; PNG at
2×, 3×, 4× or 6× (stepped down if a browser can't make one that large) or SVG. Rooms, course names
and single courses can be left off. Under the whole term it lists the dates of classes that don't
meet every week, and the days left out.

The page can't read files over the network (`connect-src 'none'`), so an SVG names its font (Roboto
Serif) instead of embedding it; where it isn't installed, the viewer uses a similar one.

### Add it to your calendar

- **Google:** on a computer, open Settings → Import & export → Import, choose the file
  and a calendar. A new calendar (such as "Fall 2026") is easiest to remove later.
- **Apple:** open the `.ics`. Calendar asks which calendar to add it to.
- **Outlook:** Calendar → Add calendar → Upload from file.

The file is a snapshot. If your timetable changes, remove the old course calendar and
import a fresh file, because re-importing doesn't update events. Each class is its own
event. Times are written in UTC and converted one occurrence at a time, so daylight
saving never shifts a class. Event UIDs are the same as the earlier Python exporter's,
so identical classes keep identical IDs.

## Project Status

**Complete**, and still updated when something should be added or changed. No new
features are planned for now.

Known limits:

- The importer reads the Banner 9 schedule page by its text patterns: course codes such
  as `ELEE 2110U`, date ranges, `03:10 PM - 04:30 PM`, `Type:` / `Building:` /
  `Room:` labels and the highlighted day letters. It was built against fictional pages
  that copy that layout. It has not been run against a real signed-in Ontario Tech
  account here, and the university can change its page at any time. If a saved page
  doesn't read correctly, try pasting it (or type the classes by hand), and check the preview against your
  schedule before importing.
- Cancellations and exams are not on the schedule page. Reading week is a guess for you to confirm.
- Safari's save formats don't keep the loaded schedule. Use Chrome, Edge or Firefox to
  save the page, or the paste option.

This is an independent utility, not an official Ontario Tech application.

## Credits

- Font: Roboto Serif by The Roboto Serif Project Authors (SIL Open Font License 1.1, see `assets/fonts/OFL-RobotoSerif.txt`).

## Author

Made by areeb ([areeb-ece.github.io](https://areeb-ece.github.io), [GitHub](https://github.com/areeb-ece)).

## License

MIT. See [LICENSE](LICENSE).
