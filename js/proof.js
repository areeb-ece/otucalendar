/* OTU Calendar, the proof: everything the page shows about a schedule, worked out from what was
 * imported and what the student answered. No DOM here, so Node can test it.
 *
 * A schedule in hand is one plain object, `D`, which is also what undo and "Keep this schedule
 * here" store:
 *   { payload, term, sample,            the imported records (ontario-tech-calendar-v1) and term code
 *     off: [classId],                   classes turned off
 *     rep: { classId: weeks },          "Repeats" changed by hand
 *     answers: { questionId: answer },  see questions()
 *     days: { "2027-03-05": "out"|"in" }, days left out, or kept inside a week left out
 *     typed: [{ text, options? }],      typed dates that still need an answer
 *     dates: { start, end } | null,     first and last class, when the page gave none
 *     reminder, name,                   minutes or null; the calendar's name or null for the term's
 *     colors: { code: 0-7… } }
 * build(D, style) works out the rest. The grid, the strip of weeks, the counts and the .ics all
 * come from the one list of events in the file it makes. */
const OProof = (() => {
  "use strict";
  const C = (typeof module !== "undefined" && module.exports) ? require("./core.js") : OC;
  const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
  const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  const COLORS = 8;

  // ── words ────────────────────────────────────────────────────────────────
  const clock = m => { const h = Math.floor(m / 60) % 24; return `${h % 12 || 12}:${String(m % 60).padStart(2, "0")}`; };
  const half = m => (Math.floor(m / 60) % 24 < 12 ? "am" : "pm");
  /** "8:10 to 9:30 am", or "11:10 am to 2:00 pm" across noon. */
  const span = (a, b) => `${clock(a)}${half(a) === half(b) ? "" : " " + half(a)} to ${clock(b)} ${half(b)}`;
  const monthDay = n => { const p = C.ymd(n); return `${MONTHS[p.m - 1]} ${p.d}`; };
  const shortDay = n => { const p = C.ymd(n); return `${MONTHS[p.m - 1].slice(0, 3)} ${p.d}`; };
  const longDay = n => `${DAYS[C.weekday(n)]}, ${monthDay(n)}`;
  /** "February 15 to 19", "March 29 to April 2" */
  const range = (a, b) => (a === b ? monthDay(a) : C.ymd(a).m === C.ymd(b).m ? `${monthDay(a)} to ${C.ymd(b).d}` : `${monthDay(a)} to ${monthDay(b)}`);
  const and = list => (list.length < 2 ? list.join("") : `${list.slice(0, -1).join(", ")} and ${list[list.length - 1]}`);
  const plural = (n, one, many = one + "s") => `${n} ${n === 1 ? one : many}`;
  const classes = n => plural(n, "class", "classes");
  const numberWord = n => ["No", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine"][n] || String(n);
  function termName(t) {
    const m = /^(\d{4})(01|05|09)$/.exec(t || "");
    return m ? `${{ "01": "Winter", "05": "Spring/Summer", "09": "Fall" }[m[2]]} ${m[1]}` : "";
  }

  // ── Ontario's statutory holidays ─────────────────────────────────────────
  /** The nth Monday of a month, or with n = 0 the last one on or before `d`. */
  const nthMonday = (y, m, n) => { const a = C.dayNum(y, m, 1); return a + (7 - C.weekday(a)) % 7 + 7 * (n - 1); };
  function easter(y) { // Gregorian computus (Butcher)
    const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25);
    const g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4;
    const l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
    return C.dayNum(y, Math.floor((h + l - 7 * m + 114) / 31), (h + l - 7 * m + 114) % 31 + 1);
  }
  const holidays = y => {
    const may24 = C.dayNum(y, 5, 24);
    return [
      { name: "Family Day", day: nthMonday(y, 2, 3) },
      { name: "Good Friday", day: easter(y) - 2 },
      { name: "Victoria Day", day: may24 - C.weekday(may24) },
      { name: "Canada Day", day: C.dayNum(y, 7, 1) },
      { name: "the Civic Holiday", day: nthMonday(y, 8, 1) },
      { name: "Labour Day", day: nthMonday(y, 9, 1) },
      { name: "Thanksgiving", day: nthMonday(y, 10, 2) },
    ];
  };

  // ── typed dates ──────────────────────────────────────────────────────────
  const monthOf = w => MONTHS.findIndex(m => w.length >= 3 && m.toLowerCase().startsWith(w.toLowerCase().replace(/^sept$/i, "sep")));
  function realDay(y, m, d) { const n = C.dayNum(y, m, d), p = C.ymd(n); return m >= 1 && m <= 12 && p.m === m && p.d === d ? n : null; }
  /** A day without a year is the one inside the term, or the one closest to it. */
  function inTerm(m, d, lo, hi) {
    const mid = (lo + hi) / 2, y = C.ymd(Math.round(mid)).y;
    const all = [y - 1, y, y + 1].map(x => realDay(x, m, d)).filter(n => n !== null);
    return all.length ? all.sort((a, b) => Math.abs(a - mid) - Math.abs(b - mid))[0] : null;
  }
  /** One date → { day, m } | { either: [day, day] } | null. `month` is the one a bare day number takes. */
  function oneDate(s, lo, hi, month) {
    const v = s.trim().replace(/^(mon|tue|wed|thu|fri|sat|sun)[a-z]*\.?,?\s+/i, "").replace(/(\d)(st|nd|rd|th)\b/gi, "$1");
    const done = (day, m) => (day === null ? null : { day, m });
    let x = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(v);
    if (x) return done(realDay(+x[1], +x[2], +x[3]), +x[2]);
    x = /^([a-z]{3,9})\.?\s*(\d{1,2})(?:,?\s+(\d{4}))?$/i.exec(v) || null;
    if (!x) { const r = /^(\d{1,2})[\s-]+([a-z]{3,9})\.?(?:[,\s-]+(\d{4}))?$/i.exec(v); if (r) x = [r[0], r[2], r[1], r[3]]; }
    if (x) { const m = monthOf(x[1]) + 1; return m ? done(x[3] ? realDay(+x[3], m, +x[2]) : inTerm(m, +x[2], lo, hi), m) : null; }
    x = /^(\d{1,2})[/.](\d{1,2})(?:[/.](\d{4}))?$/.exec(v);
    if (x) {
      const at = (m, d) => (x[3] ? realDay(+x[3], m, d) : m >= 1 && m <= 12 ? inTerm(m, d, lo, hi) : null);
      const a = at(+x[1], +x[2]), b = at(+x[2], +x[1]);
      if (a !== null && b !== null && a !== b) return { either: [a, b] };
      return a !== null ? done(a, +x[1]) : done(b, +x[2]);
    }
    if (month && /^\d{1,2}$/.test(v)) return done(inTerm(month, +v, lo, hi), month);
    return null;
  }
  /** What was typed under "Leave out another day", one item per date or range:
   * { text, from, to } | { text, options: [day, day] } (12/10/2027) | { text, bad: why } */
  function readDates(input, { lo, hi }) {
    const clean = String(input || "").split(/\r?\n/).map(l => l.split("#")[0]).join("\n")
      .replace(/([a-z]{3,9}\.?\s*\d{1,2}(?:st|nd|rd|th)?),\s*(\d{4})\b/gi, "$1 $2").replace(/\b(mon|tue|wed|thu|fri|sat|sun)([a-z]*),\s*/gi, "$1$2 ");
    return clean.split(/[,;\n]+|\s+and\s+/i).map(x => x.trim()).filter(Boolean).map(text => {
      const ends = text.split(/\s+to\s+|\s+through\s+|\s*\.\.\s*|\s*[–—]\s*|\s+-\s+|(?<=[a-z]\.?\s*\d{1,2}(?:st|nd|rd|th)?)-(?=\s*(?:[a-z]|\d{1,2}(?:st|nd|rd|th)?$))/i);
      if (ends.length > 2) return { text, bad: "isn’t a date or a range" };
      const a = oneDate(ends[0], lo, hi), b = ends.length === 2 ? oneDate(ends[1], lo, hi, a && a.m) : a;
      if (!a || !b) return { text, bad: "isn’t a date" };
      if (ends.length === 1 && a.either) return { text, options: a.either };
      if (a.either || b.either) return { text, bad: "could mean two dates. Write the month’s name" };
      if (b.day < a.day) return { text, bad: "ends before it starts" };
      if (b.day < lo || a.day > hi) return { text, bad: "is outside this term" };
      if (b.day - a.day > 200) return { text, bad: "is longer than a term" };
      return { text, from: a.day, to: b.day };
    });
  }

  // ── overlaps ─────────────────────────────────────────────────────────────
  /** One day's events → groups that overlap, each { list, end, n, at } with a lane per event. */
  function groups(list) {
    const out = [];
    for (const e of [...list].sort((a, b) => a.s - b.s || a.e - b.e)) {
      const g = out[out.length - 1];
      if (g && e.s < g.end) { g.list.push(e); g.end = Math.max(g.end, e.e); }
      else out.push({ list: [e], end: e.e, at: new Map() });
    }
    for (const g of out) {
      const lanes = [];
      for (const e of g.list) { let i = lanes.findIndex(end => end <= e.s); if (i < 0) i = lanes.length; lanes[i] = e.e; g.at.set(e, i); }
      g.n = lanes.length;
    }
    return out;
  }
  const clashId = (weekday, ids) => `clash:${weekday}:${[...ids].sort().join("&")}`;
  /** Every set of classes that overlaps on a weekday, without the ones inside a bigger set. */
  function clashes(events) {
    const byDay = new Map(), sets = new Map();
    for (const e of events) { if (!byDay.has(e.day)) byDay.set(e.day, []); byDay.get(e.day).push(e); }
    for (const [day, list] of [...byDay].sort((a, b) => a[0] - b[0])) for (const g of groups(list)) {
      const ids = [...new Set(g.list.map(e => e.id))];
      if (g.n < 2 || ids.length < 2) continue;
      const k = clashId(C.weekday(day), ids);
      if (!sets.has(k)) sets.set(k, { id: k, weekday: C.weekday(day), ids, days: [] });
      sets.get(k).days.push(day);
    }
    const all = [...sets.values()];
    return all.filter(x => !all.some(y => y !== x && y.weekday === x.weekday && y.ids.length > x.ids.length && x.ids.every(i => y.ids.includes(i))))
      .sort((a, b) => a.weekday - b.weekday || a.days[0] - b.days[0]);
  }

  // ── classes ──────────────────────────────────────────────────────────────
  const classId = m => [m.term, m.code, m.kind, m.crn, m.days.join(""), m.startTime, m.endTime].join("|");
  const kindOf = m => m.kind || "Class";
  const nameOf = m => `${m.code} ${kindOf(m)}`;
  const shortKind = k => { const v = k.toLowerCase(); return /^lec/.test(v) ? "Lec" : /^lab/.test(v) ? "Lab" : /^tut/.test(v) ? "Tut" : /^sem/.test(v) ? "Sem" : k; };
  /** "every 2 weeks", or "" for a class that meets every week. */
  function everyText(c) {
    if (c.every > 1) return `every ${c.every} weeks`;
    return c.single ? `${shortDay(c.first)} only` : c.every === 0 ? "some weeks" : "";
  }
  /** The rest of a class's pattern for its row: "every 2 weeks from Jan 15", "Jan 18, Feb 1 and Mar 8". */
  function patternText(c, termLo, termHi) {
    if (c.single) return `${shortDay(c.first)} only`;
    if (c.every > 1) return `every ${c.every} weeks from ${shortDay(c.first)}`;
    if (c.every === 0) return c.dates.length <= 5 ? and(c.dates.map(shortDay)) : `some weeks, ${shortDay(c.first)} to ${shortDay(c.last)}`;
    return c.first - termLo >= 7 || termHi - c.last >= 7 ? `${shortDay(c.first)} to ${shortDay(c.last)}` : "";
  }

  /** A colour per course, in the order they're first seen; one it has is never taken away. */
  function colorsFor(had, courses) {
    const out = { ...had };
    for (const c of courses) {
      if (out[c.code] !== undefined) continue;
      const used = new Set(Object.values(out));
      let i = [...Array(COLORS).keys()].find(x => !used.has(x));
      if (i === undefined) { // the ninth course on: share with whoever meets on the fewest of its days
        const cost = x => Object.entries(out).filter(([, v]) => v === x).reduce((t, [code]) => t + 1 + 10 * [...((courses.find(y => y.code === code) || {}).days || [])].filter(d => c.days.has(d)).length, 0);
        i = [...Array(COLORS).keys()].sort((a, b) => cost(a) - cost(b) || a - b)[0];
      }
      out[c.code] = i;
    }
    return out;
  }

  // ── everything, from D ───────────────────────────────────────────────────
  const ORDER = ["lecture", "laboratory", "lab", "tutorial", "seminar"];
  const order = k => { const i = ORDER.indexOf(k.toLowerCase()); return i < 0 ? 9 : i; };
  const empty = () => ({ payload: null, term: "", sample: false, off: [], rep: {}, answers: {}, days: {}, typed: [], dates: null, reminder: null, name: null, colors: {} });

  function guess(all, lo, hi, term) {
    const cp = C.classPatterns(all);
    const i = C.readingWeek(cp);
    if (i >= 0) return { start: cp.weeks[i], why: cp.empty.includes(i) ? "Nothing on your schedule meets that week." : "Neither set of alternating classes meets that week." };
    const fall = /09$/.test(term), y = [C.ymd(lo).y, C.ymd(hi).y];
    for (const x of y) {
      const day = fall ? nthMonday(x, 10, 2) : nthMonday(x, 2, 3);
      if (day >= lo && day <= hi) return { start: day, why: `Probably the week of ${fall ? "Thanksgiving" : "Family Day"}.` };
    }
    return null;
  }

  function build(D, style = C.DEFAULT_STYLE, now) {
    const V = { meetings: [], classes: [], issues: [], events: [], weeks: [], questions: [], open: [], count: 0, ics: "", error: "", out: new Map(), term: D.term };
    if (!D.payload) return V;
    const A = D.answers;
    const put = new Set(Object.keys(A).filter(k => k.startsWith("status:") && A[k] === "in").map(k => k.slice(7)));
    const day = v => (v ? C.parseDate(v) : null);
    const norm = C.normalize(D.payload, { start: D.dates ? day(D.dates.start) : null, end: D.dates ? day(D.dates.end) : null, put });
    V.issues = norm.issues; V.warnings = norm.warnings;
    V.meetings = norm.meetings;
    for (const m of V.meetings) if (!m.term) m.term = D.term;
    V.term = D.term || (V.meetings.find(m => m.term) || {}).term || "";
    V.termName = termName(V.term);
    const firstSeen = [];
    for (const m of V.meetings) { let c = firstSeen.find(x => x.code === m.code); if (!c) firstSeen.push(c = { code: m.code, days: new Set() }); m.days.forEach(d => c.days.add(d)); }
    V.colors = colorsFor(D.colors, firstSeen);
    V.meetings.sort((a, b) => a.code.localeCompare(b.code) || order(a.kind) - order(b.kind) || a.startTime - b.startTime || a.startDate - b.startDate);
    for (const m of V.meetings) {
      m.id = classId(m);
      if (D.rep[m.id] && m.endDate - m.startDate >= 7) m.intervalWeeks = D.rep[m.id];
      // Typed by hand, or saved with a reading week: that week isn't counted toward the repeat.
      // Banner's own dates already leave it out, so those are only skipped.
      if (m.breakDays) V.given = m.breakDays;
    }
    if (!V.meetings.length) { addIssueQuestions(D, V); finish(D, V); return V; }
    const lo = Math.min(...V.meetings.map(m => m.startDate)), hi = Math.max(...V.meetings.map(m => m.endDate));
    V.lo = lo; V.hi = hi;
    const read = A.read || (V.given ? "given" : ""), readDay = /^\d/.test(read) ? C.parseDate(read) : null;
    for (const m of V.meetings) if (m.hand || m.breakDays) {
      if (readDay !== null) m.breakDays = [readDay, readDay + 6]; else if (read !== "given") delete m.breakDays;
    }
    const raw = m => [...C.occurrences(m)].map(x => x[2]);

    // ── which days are left out, and why
    if (readDay !== null) for (let d = 0; d < 7; d++) V.out.set(readDay + d, "Reading week");
    if (read === "given") for (let d = V.given[0]; d <= V.given[1]; d++) V.out.set(d, "Reading week");
    const hol = [];
    for (let y = C.ymd(lo).y; y <= C.ymd(hi).y; y++) hol.push(...holidays(y).filter(x => x.day >= lo && x.day <= hi));
    for (const x of hol) if (A["hol:" + C.isoDay(x.day)] === "out") V.out.set(x.day, x.name);
    for (const [iso, v] of Object.entries(D.days)) { const n = C.parseDate(iso); if (v === "in") V.out.delete(n); else if (!V.out.has(n)) V.out.set(n, "Left out"); }

    // ── the file, and every event in it
    const off = new Set(D.off), on = V.meetings.filter(m => !off.has(m.id));
    V.name = D.name === null || D.name === undefined ? V.termName || "Ontario Tech courses" : D.name || V.termName || "Ontario Tech courses";
    const skip = new Set(V.out.keys());
    if (on.length) {
      try {
        const file = C.makeCalendar(on, { skip, reminder: D.reminder, style, name: V.name, ...(now ? { now } : {}) });
        V.ics = file.ics; V.count = file.count;
        const of = new Map(file.events.map(e => [e.uid, on[e.meetingIndex]]));
        V.events = C.parseIcs(file.ics).events.map(e => {
          const a = C.localOf(e.start), b = C.localOf(e.end), m = of.get(e.uid);
          return { ...e, m, id: m.id, day: a.day, s: a.mins, until: b.mins, e: b.day > a.day ? 24 * 60 : Math.max(b.mins, a.mins + 15) };
        });
      } catch (e) { V.error = e.message; }
    }

    // ── classes: the rows of the course panels (a lab listed one date at a time is one class)
    const cp = C.classPatterns(V.meetings, skip);
    V.classes = cp.classes.map(c => {
      const ms = c.members.map(k => V.meetings[k]), m = ms[0];
      const dates = [...new Set(ms.flatMap(raw))].sort((a, b) => a - b);
      const gap = Math.max(...ms.map(x => (x.endDate - x.startDate >= 7 ? x.intervalWeeks : 0)));
      const single = dates.length === 1;
      return { id: m.id, m, members: ms, rooms: c.rooms, dates, first: dates[0] ?? m.startDate, last: dates[dates.length - 1] ?? m.endDate, single,
        every: gap > 1 ? gap : gap === 1 || c.weekly ? 1 : c.biweekly ? 2 : 0, listed: gap === 0 && dates.length > 1,
        on: !off.has(m.id), n: V.events.filter(e => e.id === m.id).length, color: V.colors[m.code] };
    });
    V.classOf = new Map(V.classes.map(c => [c.id, c]));
    for (const c of V.classes) { c.everyText = everyText(c); c.pattern = patternText(c, lo, hi); }
    V.codes = [...new Set(V.classes.map(c => c.m.code))].sort((a, b) => V.colors[a] - V.colors[b] || a.localeCompare(b));

    // ── weeks
    const first = lo - C.weekday(lo);
    for (let w = first; w <= hi && V.weeks.length < 60; w += 7) V.weeks.push({ start: w, events: V.events.filter(e => e.day >= w && e.day < w + 7) });
    const days = V.meetings.flatMap(m => m.days);
    V.days = days.includes(6) ? 7 : days.includes(5) ? 6 : 5;
    V.h0 = Math.min(8, Math.floor(Math.min(...V.meetings.map(m => m.startTime)) / 60));
    V.h1 = Math.max(V.h0 + 4, Math.ceil(Math.max(...V.meetings.map(m => (m.endTime < m.startTime ? 1440 : m.endTime))) / 60));
    V.weekOf = d => Math.floor((d - first) / 7);

    // ── questions
    const Q = V.questions, left = on.filter(m => m);
    const dayClasses = d => [...new Set(left.filter(m => raw(m).includes(d)).map(nameOf))];
    addIssueQuestions(D, V, "dates");
    const term = V.term || `${C.ymd(lo).y}${C.ymd(lo).m >= 9 ? "09" : C.ymd(lo).m >= 5 ? "05" : "01"}`;
    let guessed = null;
    if (/(01|09)$/.test(term) && V.weeks.length >= 6 || V.given) {
      guessed = guess(left.length ? left : V.meetings, lo, hi, term);
      const wk = readDay !== null ? readDay : read === "given" ? V.given[0] - C.weekday(V.given[0]) : guessed && guessed.start;
      Q.push({ id: "read", title: "Which week is reading week?", text: guessed ? guessed.why : "Your schedule doesn’t say.", link: true, guess: guessed && guessed.start, week: wk === null ? -1 : V.weekOf(wk),
        answer: read, done: read === "none" ? "No reading week" : "Reading week left out", gone: read && read !== "none" ? "reading week" : "",
        opts: [...(guessed ? [[C.isoDay(guessed.start), range(guessed.start, guessed.start + 4)]] : []), ["pick", guessed ? "Another week" : "Pick the week"], ["none", "There isn’t one"]] });
    }
    const readStart = readDay !== null ? readDay : read === "given" ? V.given[0] : read === "none" || !guessed ? null : guessed.start;
    const readEnd = read === "given" ? V.given[1] : readStart === null ? null : readStart + 6;
    for (const x of hol) {
      const id = "hol:" + C.isoDay(x.day), has = dayClasses(x.day);
      if (!has.length || (readStart !== null && x.day >= readStart && x.day <= readEnd)) continue;
      if (!A[id] && D.days[C.isoDay(x.day)] === "out") continue; // already left out by hand
      const Name = x.name.replace(/^the /, "");
      Q.push({ id, title: `Leave out ${x.name}, ${monthDay(x.day)}?`, text: `You have ${and(has)} that day.`, week: V.weekOf(x.day), day: x.day,
        answer: A[id] || "", done: A[id] === "in" ? `${Name} kept` : `${Name} left out`, gone: A[id] === "out" ? x.name : "", opts: [["out", "Leave it out"], ["in", "Keep it"]] });
    }
    addIssueQuestions(D, V, "time");
    for (const c of clashes(V.events)) {
      const list = c.ids.map(i => V.classOf.get(i)).sort((a, b) => a.m.startTime - b.m.startTime || a.m.endTime - b.m.endTime), n = numberWord(list.length), once = c.days.length === 1;
      const when = once ? `on ${longDay(c.days[0])}` : `on ${DAYS[c.weekday]}s`;
      const often = c.days.length * 2 >= V.weeks.length;
      Q.push({ id: c.id, title: `${n} classes at once ${when}`, text: `${and(list.map(x => nameOf(x.m)))}.`, clash: c, week: often ? -1 : V.weekOf(c.days[0]), first: V.weekOf(c.days[0]), ids: c.ids,
        answer: A[c.id] || "", done: `${n} classes at once ${when}, kept`, gone: "", opts: [["both", list.length === 2 ? "Keep both" : "Keep them all"], ["off", "Turn one off"]] });
    }
    addIssueQuestions(D, V, "status");
    finish(D, V);
    return V;
  }

  /** The questions about classes that aren't on the sheet: no dates, no time, or not registered. */
  function addIssueQuestions(D, V, only) {
    const Q = V.questions, A = D.answers, is = (i, ...t) => t.includes(i.type);
    const label = i => `${i.code}${i.kind && V.issues.filter(x => x.code === i.code && x.type === i.type).length + V.meetings.filter(m => m.code === i.code).length > 1 ? " " + i.kind : ""}`;
    const none = V.issues.filter(i => is(i, "dates"));
    if ((!only || only === "dates") && (none.length || D.dates)) {
      const names = [...new Set(none.map(i => i.code))];
      Q.push({ id: "dates", kind: "dates", week: -1, title: `${names.length > 3 ? "These courses have" : and(names) + (names.length > 1 ? " have" : " has")} no dates`, text: "The page gave no first and last class.",
        answer: D.dates ? "set" : A.dates || "", done: D.dates ? `Classes run ${monthDay(C.parseDate(D.dates.start))} to ${monthDay(C.parseDate(D.dates.end))}` : `${names.length > 3 ? plural(names.length, "course") : and(names)} left out, no dates`,
        gone: A.dates === "out" && !D.dates ? `${and(names)}, which ${names.length > 1 ? "have" : "has"} no dates` : "", opts: [["out", names.length > 1 ? "Leave them out" : "Leave it out"]] });
    }
    if (!only || only === "time") for (const i of V.issues.filter(x => is(x, "time", "bad"))) {
      const id = "time:" + i.id, bad = i.type === "bad";
      Q.push({ id, issue: i, week: -1, title: bad ? `${label(i)} can’t be read` : `${label(i)} has no time`,
        text: bad ? `${i.message[0].toUpperCase()}${i.message.slice(1)}.` : i.online ? "It’s online, and the file can only hold classes with a time." : "The file can only hold classes with a time.",
        answer: A[id] || "", done: A[id] === "add" ? `${label(i)}, time added` : `${label(i)} left out${bad ? "" : ", no time"}`, gone: A[id] === "out" ? `${label(i)}, which ${bad ? "couldn’t be read" : "has no time"}` : "", opts: [["out", "Leave it out"], ["add", "Add a time"]] });
    }
    if (!only || only === "status") for (const i of V.issues.filter(x => is(x, "status"))) {
      const id = "status:" + i.id, why = i.waiting ? "wait-listed" : "dropped";
      Q.push({ id, issue: i, week: -1, title: `${label(i)} was left out`, text: i.waiting ? "You’re on its wait list." : "The page lists it as dropped.",
        answer: A[id] || "", done: A[id] === "in" ? `${label(i)} put in` : `${label(i)} left out, ${why}`, gone: A[id] === "out" ? `${label(i)}, which is ${why}` : "", opts: [["out", "That’s right"], ["in", "Put it in"]] });
    }
  }

  function finish(D, V) {
    D.typed.forEach((t, k) => V.questions.push(t.options
      ? { id: "typed:" + t.text, kind: "either", at: k, week: -1, title: `Which day is ${t.text}?`, text: "It can be read two ways.", answer: "", opts: t.options.map(n => [C.isoDay(n), monthDay(n)]).concat([["drop", "Neither"]]) }
      : { id: "typed:" + t.text, kind: "typed", at: k, week: -1, title: `“${t.text}” ${t.bad}`, text: "", answer: "", opts: [["fix", "Type it again"], ["drop", "Forget it"]] }));
    V.questions.forEach((q, i) => { q.n = i + 1; });
    V.open = V.questions.filter(q => !q.answer);
    V.empty = !V.meetings.length;
    V.ready = !V.open.length && V.count > 0;
    // what isn't in the file, for the sentence over Download
    const gone = V.questions.map(q => q.gone).filter(Boolean);
    const byHand = Object.entries(D.days).filter(([iso, v]) => v === "out" && V.out.get(C.parseDate(iso)) === "Left out").map(([iso]) => C.parseDate(iso)).sort((a, b) => a - b);
    for (const [a, b] of runs(byHand)) gone.push(range(a, b));
    for (const code of [...new Set(V.classes.filter(c => !c.on).map(c => c.m.code))]) {
      const mine = V.classes.filter(c => c.m.code === code), no = mine.filter(c => !c.on);
      gone.push(no.length === mine.length ? code : and([...new Set(no.map(c => nameOf(c.m)))]));
    }
    // the ones with a "which" go last, so the list still reads
    gone.sort((a, b) => /, which/.test(a) - /, which/.test(b));
    V.without = gone;
  }
  /** Day numbers → [[from, to]…] of days in a row. */
  function runs(days) {
    const out = [];
    for (const d of days) { const r = out[out.length - 1]; if (r && r[1] === d - 1) r[1] = d; else out.push([d, d]); }
    return out;
  }

  // ── importing over a schedule ────────────────────────────────────────────
  /** A schedule from fresh records. What was answered for the one it replaces is kept when it's
   * the same term, as long as the class, day or course it was about is still there. */
  function replaceWith(old, payload, term, more = {}) {
    const D = { ...empty(), payload, term, ...more };
    if (old && old.payload && !old.sample && !D.sample) {
      D.colors = { ...old.colors };
      if (term && old.term === term) for (const k of ["off", "rep", "answers", "days", "reminder", "name"]) D[k] = JSON.parse(JSON.stringify(old[k]));
    }
    return D;
  }
  /** Records added to a schedule: a course with the same CRN is replaced, the rest are added. */
  function addTo(old, payload) {
    const D = JSON.parse(JSON.stringify(old)), next = [...C.courseRecords(payload)];
    const key = c => { const crn = C.text(C.pick(c, ["courseReferenceNumber", "crn"])); return crn ? `${C.text(C.pick(c, ["term", "termCode"]))}|${crn}` : ""; };
    const keys = new Set(next.map(key).filter(Boolean));
    D.payload = { format: "ontario-tech-calendar-v1", timezone: C.TZ, courses: [...C.courseRecords(D.payload)].filter(c => !keys.has(key(c))).concat(next) };
    return D;
  }

  return { DAYS, MONTHS, clock, half, span, monthDay, shortDay, longDay, range, and, plural, classes, termName, easter, holidays, readDates, groups, clashes, clashId,
    classId, kindOf, nameOf, shortKind, colorsFor, empty, build, runs, replaceWith, addTo };
})();
if (typeof module !== "undefined" && module.exports) module.exports = OProof;
