# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Ontario Tech University students who want their term's classes in Google, Apple or
Outlook Calendar. They arrive once or twice a term (start of term, after a timetable
change), on a computer or a phone, usually from areeb-ece.github.io. They are signed in
to MyOntarioTech in another tab and want the job done in a few minutes without handing
their password to anyone.

## Product Purpose

Turn an Ontario Tech course schedule into a calendar file (`.ics`) and show, week by week,
exactly what that file contains before it is downloaded. Success: the student imports
their schedule, skips reading week and holidays, checks the preview against their
timetable, downloads the file and imports it into their calendar app.

## Positioning

- Everything runs in the browser tab. The Content Security Policy has
  `connect-src 'none'`, so the page cannot send the schedule anywhere, even by mistake.
- The week preview is drawn by parsing the generated `.ics` text back, so what the student
  sees is what their calendar app gets.
- The student brings the schedule to the page (saved page or pasted text, or
  classes entered by hand); the site never asks for university credentials.

## Operating Context

- Source: the Banner 9 "My course schedule" → Schedule Details page on ssp.mycampus.ca.
- Two ways in: saved page (`.html` / `.mhtml`) or copy and paste. JSON saved by the tool
  (or the earlier Python version) loads too. A last resort, mostly for students elsewhere:
  enter each class by hand.
- Output goes into Google Calendar (Settings → Import & export), Apple Calendar or Outlook.
  The file is a snapshot; a changed timetable means deleting the old calendar and importing
  a new file.
- Part of a family with PrereqFlow and GPA Tools (areeb-ece.github.io/GPATools/): the
  saved term's courses are what GPA Tools grades.
- Served at areeb-ece.github.io/otucalendar/ from its own repo; static, no build step.

## Capabilities and Constraints

- Import (replacing or adding), classes typed by hand, questions about what the page leaves out
  (reading week, statutory holidays, overlaps, no time, no dates, wait-listed or dropped), event
  wording with placeholders and presets, reminder, calendar name, days left out (typed or by
  pressing a day), turning a class off, repeat interval, the week with class details, the raw
  file, `.ics` and `.json` downloads, and the schedule as a picture (PNG or SVG; wide or tall;
  whole term, one week or every week) with the exact dates of alternating classes.
- Strict CSP: no inline scripts or styles, no `style` attributes (styles go through CSSOM),
  no network connections. No third-party code, no dependencies.
- Only a small part of the schedule is stored: per term, course code, title, CRN and
  schedule type, under `otu.schedule.v1`, so GPA Tools on the same site can create the
  courses a student is grading for (no rooms, instructors, dates, names or student
  numbers; never the fictional sample). A checkbox beside Download forgets it and
  stops saving (`otucalendar.shareGpa`); "Start over" leaves it. Also kept in localStorage:
  templates (`otucalendar.style`) and the light or dark choice every site here shares
  (`design.settings`). The schedule itself, with rooms, teachers and dates, is kept only if the
  student presses "Keep this schedule here" (`otucalendar.schedule.v1`). Nothing is sent anywhere.
- Its look is its own copy of the set's files; it loads nothing from another site.
- Not an official Ontario Tech application.

## Brand Commitments

- Name: OTU Calendar, set in Roboto Serif at 88% width. The three names side by side are the
  set's wordmark. "Made by areeb.", lowercase name.
- Looks like a printer's proof. One typeface for text, codes, times and figures.
- Voice: plain and short; says what happens to the student's data.

## Evidence on Hand

- `samples/sample_schedule.json` and `samples/saved-schedule-page.example.html` are
  fictional (DEMO courses) and must stay labelled as such.
- The importer has not been run against a real signed-in account; the README says so and
  nothing may claim otherwise. No users, testimonials or usage numbers exist.

## Product Principles

1. Privacy is shown, not claimed: the page states plainly what it reads and that nothing
   leaves the tab.
2. Preview before download: the student can always check the exact result first.
3. The common path is short: add the schedule, answer the questions, take the file. Everything
   else waits behind it.
4. One set: looks, words and data match PrereqFlow and GPA Tools.

## Accessibility & Inclusion

WCAG 2.2 AA in light and dark: text contrast, visible focus, full keyboard use (including week
navigation and dialogs), `prefers-reduced-motion` respected, and usable on a phone.
