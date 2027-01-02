/* OTU Tools suite: what OTU Calendar, PrereqFlow and GPA Tools share.
 *
 * The three tools are served from one address (areeb-ece.github.io), so they share
 * localStorage. Each tool writes only its own entries and reads the others'; nothing is
 * ever sent anywhere. This file is copied, unchanged, into all three repos
 * (otucalendar/js/suite.js, prereqflow/js/suite.js, GPATools/js/suite.js): change one,
 * copy it to the other two. Readers ignore fields they don't know and entries that don't
 * parse, so an older copy keeps working.
 *
 *   otu.schedule.v1   written by OTU Calendar: the courses of each imported term
 *     { format: "otu-schedule", version: 1,
 *       terms: { "202609": { courses: [{ code: "MATH 1010U", title, crns: ["40123"], kinds: ["Lecture"] }] } } }
 *
 *   otu.grades.v1     written by GPA Tools: one grade per course code (the attempt that counts)
 *     { format: "otu-grades", version: 1, cgpa: 3.21 | null,
 *       courses: { "MATH 1010U": { letter: "B+", points: 3.3, percent: 79.2 | null,
 *                                  final: true,   // false: still in progress (letter is projected)
 *                                  term: "202609", credits: 3 } } }
 *
 *   prereqflow.session.v2, prereqflow.plan.v1   PrereqFlow's own saved chart and plan,
 *     read (never written) by the others through readPrereqFlow().
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.OTUSuite = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const KEYS = { schedule: "otu.schedule.v1", grades: "otu.grades.v1", pfSession: "prereqflow.session.v2", pfPlan: "prereqflow.plan.v1" };
  // where each tool lives on areeb-ece.github.io
  const PATHS = { calendar: "/otucalendar/", prereqflow: "/prereqflow/", gpa: "/GPATools/" };

  let store = null; // tests hand in a stand-in with use()
  const ls = () => store || (typeof localStorage !== "undefined" ? localStorage : null);
  function use(s) { store = s; }
  function get(key) {
    try { const s = ls(); const v = s && s.getItem(key); return v ? JSON.parse(v) : null; } catch (e) { return null; }
  }
  function set(key, value) {
    try { const s = ls(); if (!s) return false; s.setItem(key, JSON.stringify(value)); return true; } catch (e) { return false; }
  }
  function remove(key) { try { const s = ls(); if (s) s.removeItem(key); } catch (e) { /* nothing stored */ } }

  const isObj = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
  const str = (v) => (v === null || v === undefined ? "" : String(v).trim());
  const strs = (v) => (Array.isArray(v) ? [...new Set(v.map(str).filter(Boolean))] : []);
  const numOr = (v, d) => (typeof v === "number" && isFinite(v) ? v : d);

  function normCode(s) {
    const m = str(s).match(/^([A-Za-z]{2,5})\s*(\d{3,4})([A-Za-z]?)$/);
    return m ? `${m[1].toUpperCase()} ${m[2]}${(m[3] || "").toUpperCase()}` : str(s).toUpperCase().replace(/\s+/g, " ");
  }

  // Banner term codes: year, then the month the term starts.
  const SEASONS = { "01": "Winter", "05": "Spring/Summer", "09": "Fall" };
  function termLabel(code) {
    const c = str(code);
    const m = /^(\d{4})(\d{2})$/.exec(c);
    if (m && SEASONS[m[2]]) return `${SEASONS[m[2]]} ${m[1]}`;
    return c || "No term";
  }
  function termCode(season, year) {
    const mm = Object.keys(SEASONS).find((k) => SEASONS[k].toLowerCase() === str(season).toLowerCase());
    return mm && /^\d{4}$/.test(str(year)) ? `${str(year)}${mm}` : "";
  }
  // the term a date falls in (for "this term"): Jan–Apr Winter, May–Aug Spring/Summer, Sep–Dec Fall
  function termOf(date) {
    const d = date || new Date();
    const m = d.getMonth() + 1;
    return `${d.getFullYear()}${m >= 9 ? "09" : m >= 5 ? "05" : "01"}`;
  }

  // ── OTU Calendar → others ───────────────────────────────────────────────
  function readSchedule() {
    const o = get(KEYS.schedule);
    const out = { terms: {} };
    if (!isObj(o) || !isObj(o.terms)) return out;
    for (const [term, t] of Object.entries(o.terms)) {
      if (!/^\d{6}$/.test(term) || !isObj(t) || !Array.isArray(t.courses)) continue;
      const courses = t.courses
        .filter(isObj)
        .map((c) => ({ code: normCode(c.code), title: str(c.title), crns: strs(c.crns), kinds: strs(c.kinds) }))
        .filter((c) => c.code);
      if (courses.length) out.terms[term] = { courses };
    }
    return out;
  }
  // courses: [{ code, title, crn, kind }] (one per section is fine: they're merged by code)
  function saveScheduleTerm(term, courses) {
    if (!/^\d{6}$/.test(str(term))) return false;
    const byCode = new Map();
    for (const c of courses || []) {
      const code = normCode(c.code);
      if (!code) continue;
      const e = byCode.get(code) || { code, title: str(c.title), crns: [], kinds: [] };
      if (!e.title && str(c.title)) e.title = str(c.title);
      for (const v of [].concat(c.crns || c.crn || [])) if (str(v) && !e.crns.includes(str(v))) e.crns.push(str(v));
      for (const v of [].concat(c.kinds || c.kind || [])) if (str(v) && !e.kinds.includes(str(v))) e.kinds.push(str(v));
      byCode.set(code, e);
    }
    const cur = readSchedule();
    if (byCode.size) cur.terms[str(term)] = { courses: [...byCode.values()] };
    else delete cur.terms[str(term)];
    return set(KEYS.schedule, { format: "otu-schedule", version: 1, terms: cur.terms });
  }
  function forgetSchedule(term) {
    if (term === undefined) return remove(KEYS.schedule);
    const cur = readSchedule();
    delete cur.terms[str(term)];
    if (Object.keys(cur.terms).length) set(KEYS.schedule, { format: "otu-schedule", version: 1, terms: cur.terms });
    else remove(KEYS.schedule);
  }

  // ── GPA Tools → others ──────────────────────────────────────────────────
  function readGrades() {
    const o = get(KEYS.grades);
    const out = { cgpa: null, courses: {} };
    if (!isObj(o) || !isObj(o.courses)) return out;
    out.cgpa = numOr(o.cgpa, null);
    for (const [code, g] of Object.entries(o.courses)) {
      if (!isObj(g) || !str(g.letter)) continue;
      out.courses[normCode(code)] = {
        letter: str(g.letter), points: numOr(g.points, null), percent: numOr(g.percent, null),
        final: g.final !== false, term: str(g.term), credits: numOr(g.credits, 3),
      };
    }
    return out;
  }
  function writeGrades(courses, cgpa) {
    if (!isObj(courses) || !Object.keys(courses).length) { remove(KEYS.grades); return true; }
    return set(KEYS.grades, { format: "otu-grades", version: 1, cgpa: numOr(cgpa, null), courses });
  }

  // ── PrereqFlow → others ─────────────────────────────────────────────────
  // null when PrereqFlow has nothing saved in this browser.
  function readPrereqFlow() {
    const s = get(KEYS.pfSession), p = get(KEYS.pfPlan);
    const data = isObj(s) && isObj(s.data) ? s.data : null;
    const courses = data && Array.isArray(data.courses)
      ? data.courses.filter(isObj).map((c) => ({
          code: normCode(c.code), name: str(c.name) || normCode(c.code),
          semester: numOr(+c.semester, 0), semesters: isObj(c.semesters) ? c.semesters : {},
          programs: strs(c.programs), electiveIn: strs(c.electiveIn),
        })).filter((c) => c.code)
      : [];
    const completed = isObj(p) ? strs(p.completed).map(normCode) : [];
    const goals = isObj(p) ? strs(p.goals).map(normCode) : [];
    // the semesters each program leaves for electives, one entry per slot: { program: [7, 7, 8] }
    const slots = {};
    const given = data && isObj(data.electives) && isObj(data.electives.slots) ? data.electives.slots : {};
    for (const [p, list] of Object.entries(given)) if (Array.isArray(list)) slots[p] = list.map(Number).filter((n) => Number.isInteger(n) && n > 0);
    if (!courses.length && !completed.length && !goals.length) return null;
    return {
      courses,
      programs: data ? strs(data.programs) : [],
      program: data && typeof data.filter === "string" && data.filter !== "__manual__" ? data.filter : "",
      completed, goals, slots,
    };
  }

  // Call fn when another tab or tool changes a suite entry.
  function onChange(fn) {
    if (typeof addEventListener !== "function") return;
    const watched = new Set(Object.values(KEYS));
    addEventListener("storage", (e) => { if (e.key === null || watched.has(e.key)) fn(e.key); });
  }

  return { KEYS, PATHS, use, normCode, termLabel, termCode, termOf, readSchedule, saveScheduleTerm, forgetSchedule, readGrades, writeGrades, readPrereqFlow, onChange };
});
