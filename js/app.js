/* OTU Calendar, what the page holds and how it changes: importing, answering, undo, the files,
 * and the two things kept in this browser (course names for GPA Tools, and the schedule itself
 * only when asked). Nothing here draws: js/views.js does, from App.V. */
"use strict";
const App = (() => {
  const { $, undo, say, download, typing } = SuiteUI;
  const P = OProof;
  const STYLE_KEY = "otucalendar.style", SHARE_KEY = "otucalendar.shareGpa", KEPT_KEY = "otucalendar.schedule.v1";
  const get = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const put = (k, v) => { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); return true; } catch (e) { return false; } };
  const json = v => { try { return JSON.parse(v); } catch (e) { return null; } };
  const copy = x => JSON.parse(JSON.stringify(x));

  const A = { D: null, V: P.build(P.empty()), view: "add", week: 0, style: OC.usableStyle(json(get(STYLE_KEY))) || { ...OC.PRESETS.Minimal },
    sharing: get(SHARE_KEY) !== "off", kept: false, terms: [], dirty: false, got: false, how: "", typing: "", error: "", busy: false, listOpen: false, ansOpen: false, ghosts: null, fresh: false };

  // ── changing it ──────────────────────────────────────────────────────────
  const snap = () => copy({ D: A.D, style: A.style, week: A.week, got: A.got, sharing: A.sharing, kept: A.kept });
  function rebuild() {
    A.V = P.build(A.D || P.empty(), A.style);
    if (A.D) A.D.colors = { ...A.V.colors };
    A.week = Math.max(0, Math.min(A.week, A.V.weeks.length - 1));
  }
  function save() {
    put(STYLE_KEY, JSON.stringify(A.style));
    if (A.kept && !put(KEPT_KEY, A.D ? JSON.stringify({ v: 1, D: A.D }) : null)) { A.kept = false; say("This browser is full, so the schedule isn’t kept here any more."); }
    share();
  }
  function restore(s) {
    Object.assign(A, copy(s));
    rebuild(); save();
    A.dirty = !!A.D;
    if (!A.D) A.view = "add"; else if (A.view === "add") go("week");
    draw();
  }
  function draw(more = {}) {
    Object.assign(A, { ghosts: null, fresh: false }, more);
    Views.render();
    A.ghosts = null; A.fresh = false;
  }
  /** One change with Undo. `text` is what happened; how many classes it took out or put in is added. */
  function commit(text, change, more = {}) {
    const was = snap(), before = A.V, n0 = before.count;
    change(A.D);
    rebuild();
    if (more.week >= 0) A.week = more.week;
    A.dirty = true;
    save();
    const now = new Set(A.V.events.map(e => e.uid)), w = A.V.weeks[A.week];
    const ghosts = w ? before.events.filter(e => e.day >= w.start && e.day < w.start + 7 && !now.has(e.uid) && A.V.classOf && A.V.classOf.has(e.id)) : [];
    draw({ ghosts: ghosts.length ? { week: A.week, events: ghosts } : null });
    const d = A.V.count - n0;
    undo(`${text}${more.count === false || !d ? "" : `, ${P.classes(Math.abs(d))} ${d < 0 ? "fewer" : "more"}`}.`, () => restore(was));
  }

  // ── answering ────────────────────────────────────────────────────────────
  function answer(q, v, btn) {
    if (v === "pick") return Dialogs.pickWeek(q);
    if (v === "add") return Dialogs.addClass({ issue: q.issue });
    if (q.id === "read") return setRead(v);
    if (v === "off") return SuiteUI.menu(btn, q.ids.map(id => A.V.classOf.get(id)).map(c => ({ label: `Turn off ${P.nameOf(c.m)}`, run: () => toggleClass(c.id) })), { start: true });
    if (q.kind === "typed" && v === "fix") { const t = A.D.typed[q.at].text; commit("Ready to type again", D => { D.typed.splice(q.at, 1); }, { count: false }); return typeAgain(t); }
    if (q.kind === "either" || q.kind === "typed") return commit(v === "drop" ? `${q.id.slice(6)} dropped` : `${P.monthDay(OC.parseDate(v))} left out`, D => { D.typed.splice(q.at, 1); if (v !== "drop") leave(D, OC.parseDate(v)); }, { week: v === "drop" ? -1 : A.V.weekOf(OC.parseDate(v)) });
    commit(labelFor(q, v), D => { D.answers[q.id] = v; }, { week: q.week });
  }
  /** What an answer is called once it's given, before it is. */
  function labelFor(q, v) {
    const D = copy(A.D);
    D.answers[q.id] = v;
    const x = P.build(D, A.style).questions.find(y => y.id === q.id);
    return x ? x.done : "Done";
  }
  function setRead(v) {
    commit(v === "none" ? "No reading week" : "Reading week left out", D => {
      const old = /^\d/.test(D.answers.read || "") ? OC.parseDate(D.answers.read) : null;
      for (const iso of Object.keys(D.days)) if (D.days[iso] === "in" && old !== null && OC.parseDate(iso) >= old && OC.parseDate(iso) < old + 7) delete D.days[iso];
      D.answers.read = v;
    }, { week: v === "none" ? -1 : A.V.weekOf(OC.parseDate(v)) });
  }
  function reopen(q) {
    commit(`${q.title.replace(/\?$/, "")}: open again`, D => {
      if (q.kind === "dates") { D.dates = null; delete D.answers.dates; return; }
      if (q.id === "read" && q.answer === "given") { D.answers.read = ""; for (const c of [D.payload, ...[...OC.courseRecords(D.payload)]]) { delete c.reading_week; for (const m of c.meetings || []) delete m.reading_week; } }
      delete D.answers[q.id];
      if (q.answer === "add") D.payload.courses = D.payload.courses.filter(c => c.for !== q.id);
    }, { count: false });
    const again = [...document.querySelectorAll(".asks>li")].find(li => li.dataset.q === q.id);
    if (again) { again.querySelector("h3").focus({ preventScroll: true }); again.scrollIntoView({ block: "nearest" }); }
  }

  // ── days ─────────────────────────────────────────────────────────────────
  const holidayOf = n => A.V.questions.find(q => q.day === n);
  function leave(D, n) { const q = holidayOf(n); if (q) D.answers[q.id] = "out"; else D.days[OC.isoDay(n)] = "out"; }
  function toggleDay(n) {
    const out = A.V.out.get(n), iso = OC.isoDay(n);
    commit(`${P.longDay(n)}, ${out ? "put back" : "left out"}`, D => {
      if (!out) { if (D.days[iso] === "in") delete D.days[iso]; else leave(D, n); }
      else if (out === "Left out") delete D.days[iso];
      else if (out === "Reading week") D.days[iso] = "in";
      else { const q = holidayOf(n); if (q) D.answers[q.id] = "in"; else delete D.answers["hol:" + iso]; delete D.days[iso]; }
    }, { week: A.V.weekOf(n) });
  }
  function weekBack(start) {
    const read = A.V.out.get(start) === "Reading week";
    if (read) { const q = A.V.questions.find(x => x.id === "read"); if (q) return reopen(q); }
    return putBack(start, start + 6);
  }
  function putBack(a, z) { commit(`${P.range(a, z)} put back`, D => { for (let n = a; n <= z; n++) delete D.days[OC.isoDay(n)]; }, { week: A.V.weekOf(a) }); }
  /** What was typed under "Leave out another day": the good ones go, the rest become questions. */
  function leaveOut(el) {
    const items = P.readDates(el.value, A.V);
    if (!items.length) { el.focus(); say("Type a day first, like Mar 5."); return; }
    const good = items.filter(x => x.from), rest = items.filter(x => !x.from);
    A.typing = "";
    commit(good.length ? `${P.and(good.map(x => P.range(x.from, x.to)))} left out` : `${P.plural(rest.length, "date")} to check`, D => {
      for (const x of good) for (let n = x.from; n <= x.to; n++) leave(D, n);
      for (const x of rest) if (!D.typed.some(t => t.text === x.text)) D.typed.push({ text: x.text, ...(x.options ? { options: x.options } : { bad: x.bad }) });
    }, { week: good.length ? A.V.weekOf(good[0].from) : -1 });
  }
  function typeAgain(text) { A.ansOpen = true; A.typing = text; draw(); const f = $("#another"); if (f) { f.focus(); f.select(); } }

  // ── classes ──────────────────────────────────────────────────────────────
  function toggleClass(id) {
    const c = A.V.classOf.get(id);
    commit(`${P.nameOf(c.m)} ${c.on ? "turned off" : "back on"}`, D => { if (c.on) D.off.push(id); else D.off = D.off.filter(x => x !== id); });
  }
  function repeat(c, n) { commit(`${P.nameOf(c.m)} now repeats ${n === 1 ? "every week" : `every ${n} weeks`}`, D => { D.rep[c.id] = n; }); }
  function saveClass(course, { issue, edit } = {}) {
    const put1 = D => {
      if (!Array.isArray(D.payload.courses)) D.payload = { format: "ontario-tech-calendar-v1", timezone: OC.TZ, courses: [...OC.courseRecords(D.payload)] };
      if (issue) { course.for = "time:" + issue.id; D.answers["time:" + issue.id] = "add"; }
      const at = D.payload.courses.findIndex(c => c.hand === course.hand);
      if (at >= 0) D.payload.courses[at] = { ...D.payload.courses[at], ...course }; else D.payload.courses.push(course);
    };
    const name = `${course.code} ${course.meetings[0].kind}`;
    if (!A.D) {
      A.D = { ...P.empty(), term: course.term, payload: { format: "ontario-tech-calendar-v1", timezone: OC.TZ, courses: [] } };
      put1(A.D); loaded(); return;
    }
    commit(`${name} ${edit ? "changed" : "added"}`, put1);
    if (A.view === "add") go("week");
  }
  function removeClass(hand, name) {
    commit(`${name} removed`, D => { const c = D.payload.courses.find(x => x.hand === hand); if (c && c.for) delete D.answers[c.for]; D.payload.courses = D.payload.courses.filter(x => x.hand !== hand); });
    if (!A.V.meetings.length && !A.V.issues.length) { A.D = null; A.view = "add"; rebuild(); save(); draw(); }
  }

  // ── importing ────────────────────────────────────────────────────────────
  // Banner's pages are full of inline styles and stylesheet links. Nothing in a DOMParser document
  // is applied, but the page's CSP still reports each one, so they're dropped before parsing.
  const parseHtml = html => new DOMParser().parseFromString(String(html)
    .replace(/<style\b[\s\S]*?<\/style\s*>/gi, "").replace(/<link\b[^>]*>/gi, "")
    .replace(/(<[a-z][^>]*?)\sstyle\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "$1"), "text/html");

  /** File or pasted text → { payload, term, timed }, or an Error that says what to do. */
  function read(src, { html = false, fileName = "" } = {}) {
    let r;
    if (html) {
      const d = OI.importDocument(parseHtml(src)), first = d.courses.flatMap(c => c.meetings).map(m => m.start_date).find(Boolean);
      const term = d.term || (first ? OI.termFromDate(first) : "");
      for (const c of [...d.courses, ...d.unscheduled]) c.term = term;
      r = { payload: { format: "ontario-tech-calendar-v1", timezone: OC.TZ, term, courses: d.courses }, term, unscheduled: d.unscheduled, kind: "html" };
    } else r = OI.importSource(src, { parseHtml, fileName });
    if (r.unscheduled && r.unscheduled.length) r.payload.courses = r.payload.courses.concat(r.unscheduled);
    const n = OC.normalize(r.payload, {});
    if (!n.courseCount) {
      throw new Error(r.kind === "json" ? "There are no courses in that .json file. Choose one saved from here."
        : /registrationHistory|StudentRegistrationSsb/i.test(src.slice(0, 200000)) ? "That page has no courses in it. Open Schedule Details first, then save it as “Webpage, Complete” or “Single File”. “HTML only” misses your courses."
          : fileName ? `${fileName} has no Ontario Tech courses in it. Choose the page you saved from Schedule Details.` : "There are no Ontario Tech courses in that text. Copy the whole Schedule Details page.");
    }
    return { payload: r.payload, term: r.term || (n.meetings.find(m => m.term) || {}).term || "", timed: n.meetings.length };
  }
  function loaded() {
    rebuild();
    const now = A.V.weekOf ? A.V.weekOf(OC.localOf(Date.now()).day) : 0;
    Object.assign(A, { week: now > 0 && now < A.V.weeks.length ? now : 0, got: false, how: "", typing: "", error: "", dirty: !A.D.sample, listOpen: false, ansOpen: false });
    save();
    go("week");
    const t = $(Views.phone() && $(".asks h3") ? ".asks h3" : ".lead");
    if (t) t.focus({ preventScroll: true });
    scrollTo(0, 0);
  }
  function receive(got, more = {}) {
    const run = how => {
      const was = A.D ? snap() : null;
      A.D = how === "add" ? P.addTo(A.D, got.payload) : P.replaceWith(A.D, got.payload, got.term, more);
      if (more.sample) A.kept = false;
      loaded();
      if (was) undo(how === "add" ? "Classes added" : "Schedule replaced", () => restore(was));
    };
    if (A.D && !A.D.sample && !more.sample && (A.V.meetings.length || A.V.issues.length)) Dialogs.replaceOrAdd(run); else run("replace");
  }
  function fail(msg) { A.busy = false; if (A.view === "add") { A.error = msg; draw(); } else say(msg); }
  async function readFile(file) {
    if (!file) return;
    if (file.size > OI.MAX_BYTES) return fail(`${file.name} is larger than 25 MB, so it isn’t a schedule page.`);
    if (/^(image|video|audio)\//.test(file.type) || /\.(pdf|docx?|png|jpe?g|heic|zip|ics)$/i.test(file.name)) return fail(`${file.name} isn’t a saved page. Choose the .html or .mhtml file you saved from Schedule Details, or a .json saved here.`);
    A.error = ""; A.busy = true; if (A.view === "add") draw();
    try { const got = read(await file.text(), { fileName: file.name }); A.busy = false; receive(got); if (A.view === "add") draw(); } catch (e) { fail(e.message); }
  }
  const choose = () => $("#fileInput").click();
  const sample = () => receive({ payload: copy(OSAMPLE), term: "202609" }, { sample: true });
  function startOver() {
    const was = snap();
    A.D = null; A.week = 0; A.got = false; A.error = ""; A.dirty = false;
    rebuild(); save();
    A.view = "add"; draw(); scrollTo(0, 0);
    undo("Started over", () => restore(was));
  }

  // ── what's kept in this browser ──────────────────────────────────────────
  // GPA Tools: each real term's course codes, titles, CRNs and class types, unless turned off.
  function share() {
    const terms = A.D && !A.D.sample ? OC.suiteTerms(A.V.meetings) : {};
    A.terms = Object.keys(terms);
    for (const t of A.terms) { if (A.sharing) OTUSuite.saveScheduleTerm(t, terms[t]); else OTUSuite.forgetSchedule(t); }
    put(SHARE_KEY, A.sharing ? (get(SHARE_KEY) === null ? null : "on") : "off");
  }
  const setShare = on => commit(on ? "Courses kept for GPA Tools" : "Nothing kept for GPA Tools", () => { A.sharing = on; });
  function keep(on) {
    commit(on ? "Schedule kept in this browser" : "Schedule not kept any more", () => { A.kept = on; if (!on) put(KEPT_KEY, null); });
    if (on) A.dirty = false;
  }

  // ── files ────────────────────────────────────────────────────────────────
  const fileName = ext => `ontario-tech-${A.V.term || "courses"}.${ext}`;
  function downloadIcs() {
    if (!A.V.ready) return;
    download(fileName("ics"), A.V.ics, "text/calendar;charset=utf-8");
    A.got = true; A.dirty = false;
    draw();
    const t = $("#into"); if (t) t.scrollIntoView({ block: "nearest" });
    say(`Saved ${fileName("ics")}.`);
  }
  function downloadJson() {
    const off = new Set(A.D.off);
    download(fileName("json"), JSON.stringify(OC.editableSchedule(A.V.meetings.filter(m => !off.has(m.id))), null, 2) + "\n", "application/json");
    say(`Saved ${fileName("json")}. It holds your classes, rooms and teachers.`);
  }

  // ── moving about ─────────────────────────────────────────────────────────
  function go(view) {
    const hash = view === "add" && A.D ? "#add" : "";
    if (location.hash !== hash) history.pushState(null, "", location.pathname + location.search + hash);
    A.view = A.D ? view : "add"; A.error = "";
    draw();
    if (view === "add") scrollTo(0, 0);
  }
  function setWeek(i) { A.week = Math.max(0, Math.min(A.V.weeks.length - 1, i)); draw({ fresh: true }); }

  Object.assign(A, { commit, answer, setRead, reopen, toggleDay, weekBack, putBack, leaveOut, toggleClass, repeat, saveClass, removeClass, read, receive, readFile, choose, sample, startOver,
    share: setShare, keep, fileName, downloadIcs, downloadJson, go, setWeek });

  // ── wiring ───────────────────────────────────────────────────────────────
  $("#fileInput").addEventListener("change", e => { const f = e.target.files[0]; e.target.value = ""; readFile(f); });
  let depth = 0;
  const files = e => e.dataTransfer && [...e.dataTransfer.types].includes("Files") && !$("dialog[open]");
  const veil = on => { const d = $("#drop"); if (d && A.view === "add") { d.classList.toggle("over", on); const t = d.querySelector("h2"); if (t) t.textContent = on ? "Let go to read it" : "Drop your saved page here"; } else $("#veil").hidden = !on; };
  addEventListener("dragenter", e => { if (!files(e)) return; e.preventDefault(); if (!depth++) veil(true); });
  addEventListener("dragover", e => { if (files(e)) e.preventDefault(); });
  addEventListener("dragleave", e => { if (!files(e)) return; depth = Math.max(0, depth - 1); if (!depth) veil(false); });
  addEventListener("drop", e => { if (!files(e)) return; e.preventDefault(); depth = 0; veil(false); $("#veil").hidden = true; readFile(e.dataTransfer.files[0]); });
  addEventListener("keydown", e => {
    if (A.view !== "week" || !A.V.weeks.length || e.ctrlKey || e.metaKey || e.altKey || typing(e.target) || $("dialog[open]") || $(".menu")) return;
    const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (!d) return;
    e.preventDefault();
    if (A.V.weeks[A.week + d]) setWeek(A.week + d);
  });
  // swipe the day list sideways to change week
  let from = null;
  addEventListener("touchstart", e => { const t = e.target.closest && e.target.closest("#days"); from = t && e.touches.length === 1 ? [e.touches[0].clientX, e.touches[0].clientY] : null; }, { passive: true });
  addEventListener("touchend", e => {
    if (!from) return;
    const dx = e.changedTouches[0].clientX - from[0], dy = e.changedTouches[0].clientY - from[1];
    from = null;
    if (Math.abs(dx) > 60 && Math.abs(dx) > 2 * Math.abs(dy) && A.V.weeks[A.week + (dx < 0 ? 1 : -1)]) setWeek(A.week + (dx < 0 ? 1 : -1));
  }, { passive: true });
  let width = document.documentElement.clientWidth;
  addEventListener("resize", () => { const w = document.documentElement.clientWidth; if (w !== width) { width = w; if (!$("dialog[open]")) draw(); } });
  addEventListener("popstate", () => { A.view = A.D && location.hash !== "#add" ? "week" : "add"; draw(); });
  addEventListener("beforeunload", e => { if (A.D && A.dirty && !A.kept && !A.D.sample) e.preventDefault(); });

  function start() {
    const saved = get(KEPT_KEY), k = json(saved);
    if (saved !== null) {
      try {
        if (!k || !k.D || !k.D.payload) throw new Error("unreadable");
        A.D = { ...P.empty(), ...k.D }; A.kept = true; rebuild();
        const now = A.V.weekOf ? A.V.weekOf(OC.localOf(Date.now()).day) : 0;
        A.week = now > 0 && now < A.V.weeks.length ? now : 0;
        A.view = location.hash === "#add" ? "add" : "week";
        share();
      } catch (e) { A.D = null; A.kept = false; A.V = P.build(P.empty()); A.view = "add"; A.error = "The schedule kept in this browser can’t be read. Add it again."; }
    }
    if (!A.D && location.hash === "#add") history.replaceState(null, "", location.pathname);
    draw();
  }
  A.start = start;
  return A;
})();
App.start();
