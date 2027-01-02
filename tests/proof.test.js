"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const C = require("../js/core.js"), P = require("../js/proof.js");
const fixture = f => JSON.parse(JSON.stringify(require(`./fixtures/${f}.json`)));
const open = (f, more = {}) => ({ ...P.empty(), payload: fixture(f), term: "202701", ...more });
const iso = n => C.isoDay(n);
const titles = V => V.open.map(q => q.title);

test("the questions of a term, and how each answer changes the file", () => {
  const D = open("winter");
  let V = P.build(D);
  assert.deepEqual(titles(V), ["Which week is reading week?", "Leave out Good Friday, March 26?", "MATH 1850U has no time", "Two classes at once on Mondays"]);
  assert.equal(V.count, 143);
  assert.equal(V.ready, false, "not ready while a question is open");
  assert.equal(iso(V.questions[0].guess), "2027-02-15");
  assert.match(V.questions[0].text, /^Probably the week of Family Day/, "a guess stays a guess");
  D.answers.read = "2027-02-15"; V = P.build(D);
  assert.equal(V.count, 132);
  assert.ok(!V.questions.some(q => /Family Day/.test(q.title)), "a holiday inside reading week isn't asked about");
  D.answers["hol:2027-03-26"] = "out"; V = P.build(D);
  assert.equal(V.count, 131);
  for (const q of V.open) D.answers[q.id] = q.clash ? "both" : "out";
  V = P.build(D);
  assert.ok(V.ready);
  assert.deepEqual(V.without, ["reading week", "Good Friday", "MATH 1850U, which has no time"]);
});

test("the sheet, the strip, the counts and the file are one list of events", () => {
  const V = P.build(open("winter", { answers: { read: "2027-02-15" }, days: { "2027-03-05": "out" } }));
  const inFile = (V.ics.match(/BEGIN:VEVENT/g) || []).length;
  assert.equal(V.count, inFile);
  assert.equal(V.events.length, inFile);
  assert.equal(V.weeks.reduce((n, w) => n + w.events.length, 0), inFile);
  assert.equal(V.classes.reduce((n, c) => n + c.n, 0), inFile);
  assert.ok(!V.events.some(e => iso(e.day) === "2027-03-05" || e.day >= C.parseDate("2027-02-15") && e.day < C.parseDate("2027-02-22")));
});

test("statutory holidays fall on the right days", () => {
  const on = y => Object.fromEntries(P.holidays(y).map(x => [x.name.replace(/^the /, ""), iso(x.day)]));
  assert.deepEqual(on(2027), { "Family Day": "2027-02-15", "Good Friday": "2027-03-26", "Victoria Day": "2027-05-24", "Canada Day": "2027-07-01", "Civic Holiday": "2027-08-02", "Labour Day": "2027-09-06", Thanksgiving: "2027-10-11" });
  assert.equal(on(2026)["Good Friday"], "2026-04-03");
  assert.equal(on(2026)["Victoria Day"], "2026-05-18");
  assert.equal(on(2028)["Good Friday"], "2028-04-14");
});

test("typed dates: many forms, both readings of a day and month, and what can't be read", () => {
  const span = { lo: C.parseDate("2027-01-11"), hi: C.parseDate("2027-04-09") };
  const read = t => P.readDates(t, span).map(x => x.bad || (x.options ? x.options.map(iso) : x.from === x.to ? iso(x.from) : `${iso(x.from)}..${iso(x.to)}`));
  for (const t of ["2027-03-05", "Mar 5", "March 5", "march 5th", "Mar 5, 2027", "Friday, March 5"]) assert.deepEqual(read(t), ["2027-03-05"], t);
  for (const t of ["Feb 3 to Feb 5", "Feb 3 to 5", "Feb 3-5", "Feb 3 – 5", "2027-02-03..2027-02-05", "2027-02-03 to 2027-02-05"]) assert.deepEqual(read(t), ["2027-02-03..2027-02-05"], t);
  assert.deepEqual(read("Mar 5, Mar 12 and Mar 19"), ["2027-03-05", "2027-03-12", "2027-03-19"]);
  assert.deepEqual(read("3/4/2027"), [["2027-03-04", "2027-04-03"]], "asked, not guessed");
  assert.deepEqual(read("3/26"), ["2027-03-26"], "only one reading is a date");
  for (const t of ["blah", "Feb 30", "Mar 5 to Mar 1", "Dec 25"]) assert.equal(typeof read(t)[0], "string", t), assert.ok(!/^\d{4}-/.test(read(t)[0]), t);
});

test("a typed date that can't be read holds the file back", () => {
  const D = open("winter", { answers: { read: "none", "hol:2027-02-15": "in", "hol:2027-03-26": "in" } });
  for (const q of P.build(D).open) D.answers[q.id] = q.clash ? "both" : "out";
  assert.ok(P.build(D).ready);
  D.typed.push({ text: "blah", bad: "isn’t a date" });
  assert.equal(P.build(D).ready, false);
  assert.equal(titles(P.build(D))[0], "“blah” isn’t a date");
});

test("overlaps are found in real weeks, in groups, and an answer is for that group only", () => {
  const V = P.build(open("heavy"));
  const q = V.questions.filter(x => x.clash);
  assert.deepEqual(q.map(x => x.title), ["Three classes at once on Mondays", "Two classes at once on Wednesdays"]);
  const D = open("heavy", { answers: { [q[0].id]: "both" } });
  assert.deepEqual(titles(P.build(D)).filter(t => /at once/.test(t)), ["Two classes at once on Wednesdays"]);
  D.off.push(q[0].ids[0]);
  assert.deepEqual(titles(P.build(D)).filter(t => /at once/.test(t)), ["Two classes at once on Mondays", "Two classes at once on Wednesdays"], "a different set is asked about again");
});

test("classes in alternate weeks at the same time don't overlap", () => {
  const V = P.build(open("winter"));
  assert.ok(V.classes.filter(c => c.every === 2).length >= 2, "two alternating labs at one time");
  assert.ok(!V.questions.some(q => q.clash && q.clash.weekday === 4));
});

test("a course keeps its colour when others come and go, and the ninth shares one", () => {
  const V = P.build(open("winter")), had = V.colors;
  const course = (code, days) => ({ code, days: new Set(days) });
  const more = P.colorsFor(had, [course("NEWW 1000U", [0]), ...Object.keys(had).map(c => course(c, [0]))]);
  for (const c of Object.keys(had)) assert.equal(more[c], had[c]);
  const nine = P.colorsFor({}, [..."ABCDEFGHI"].map((x, i) => course(x, i === 3 ? [4] : [0])).concat());
  assert.equal(new Set(Object.values(nine)).size, 8);
  assert.equal(nine.I, nine.D, "shares with the course on other days");
});

test("dates the page didn't give are asked for, once for every course", () => {
  const course = (code, crn) => ({ term: "202701", code, title: code, crn, meetings: [{ kind: "Lecture", days: ["Mon"], start_time: crn === "70001" ? "09:00" : "11:00", end_time: crn === "70001" ? "10:00" : "12:00", room: "1" }] });
  const D = { ...P.empty(), term: "202701", payload: { courses: [course("AAAA 1000U", "70001"), course("BBBB 1000U", "70002")] } };
  let V = P.build(D);
  assert.deepEqual(titles(V), ["AAAA 1000U and BBBB 1000U have no dates"]);
  assert.equal(V.count, 0);
  D.dates = { start: "2027-01-11", end: "2027-02-01" };
  V = P.build(D);
  assert.equal(V.count, 8);
  D.dates = null; D.answers.dates = "out";
  V = P.build(D);
  assert.equal(V.ready, false, "nothing to put in a file");
  assert.match(V.without[0], /which have no dates/);
});

test("wait-listed and dropped courses are named and can be put in", () => {
  const p = fixture("winter");
  const c = p.courses.find(x => x.code === "ENGR 1200U");
  c.status = "Wait Listed";
  const D = { ...P.empty(), term: "202701", payload: p, answers: { read: "none" } };
  let V = P.build(D);
  const q = V.questions.find(x => x.kind === undefined && x.id.startsWith("status:"));
  assert.match(q.title, /^ENGR 1200U was left out$/);
  assert.equal(q.text, "You’re on its wait list.");
  const without = V.count;
  D.answers[q.id] = "in"; V = P.build(D);
  assert.ok(V.count > without);
  D.answers[q.id] = "out"; V = P.build(D);
  assert.equal(V.count, without);
  assert.ok(V.without.includes("ENGR 1200U, which is wait-listed"));
  // listed twice, with another left-out course between: each answer still finds its own
  const d = p.courses.find(x => x.code === "PHY 1020U");
  d.status = "Dropped";
  p.courses.push({ ...c, meetings: c.meetings.map(m => ({ ...m, room: "2" })) });
  const ids = C.normalize(p).issues.filter(i => i.type === "status").map(i => i.id);
  assert.equal(ids.length, 2);
  const crns = put => C.normalize(p, { put: new Set(put) }).meetings.map(m => m.crn);
  const engr = ids.find(x => C.normalize(p).issues.find(i => i.id === x).code === "ENGR 1200U");
  assert.ok(crns([engr]).includes(c.crn) && !crns([engr]).includes(d.crn));
});

test("importing again keeps the answers for the same term, and adding replaces a course with the same CRN", () => {
  const old = open("winter", { answers: { read: "2027-02-15" }, reminder: 10 });
  old.colors = P.build(old).colors;
  assert.equal(P.replaceWith(old, fixture("winter"), "202701").answers.read, "2027-02-15");
  assert.equal(P.replaceWith(old, fixture("winter"), "202701").reminder, 10);
  assert.deepEqual(P.replaceWith(old, fixture("winter"), "202609").answers, {});
  const twice = P.addTo(old, fixture("winter"));
  assert.equal(P.build(twice).count, P.build(old).count, "the same classes aren't doubled");
});

test("nothing imported is an empty sheet, not an error", () => {
  const V = P.build(P.empty());
  assert.deepEqual([V.count, V.open.length, V.weeks.length], [0, 0, 0]);
});
