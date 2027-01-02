/* OTU Calendar, everything entered or read in a dialog: pasting the page, typing a class,
 * a class's details, another reading week, the event wording, the raw file. */
"use strict";
const Dialogs = (() => {
  const { $, h, dialog, field, check } = SuiteUI;
  const P = OProof, b = Views.b;
  const primary = text => h("button", { class: "b go", type: "submit" }, text);
  const fact = (k, v) => (v ? [h("dt", { text: k }), h("dd", {}, v)] : []);

  // ── paste the page ───────────────────────────────────────────────────────
  // The copied page's HTML is used when the clipboard has it: that's how highlighted days survive.
  function paste() {
    let html = null, asText = "";
    const area = h("textarea", { class: "f paste", id: "pasteText", spellcheck: "false", "aria-describedby": "pasteBad", onpaste: e => {
      const v = e.clipboardData && e.clipboardData.getData("text/html");
      html = v && v.length < OI.MAX_BYTES ? v : null;
      setTimeout(() => { asText = area.value; }, 0);
    } });
    const bad = h("p", { class: "bad", id: "pasteBad", role: "alert" });
    dialog({ title: "Paste the page", key: "paste", first: "#pasteText",
      body: [field("What you copied from Schedule Details", area, Views.touch() ? null : "On that page, press Ctrl A then Ctrl C, or ⌘ A then ⌘ C."), bad],
      foot: [primary("Read it")],
      submit: () => {
        if (!area.value.trim()) { bad.textContent = "Paste the page first."; area.focus(); return false; }
        try {
          let got = null;
          if (html && area.value === asText) { try { got = App.read(html, { html: true }); } catch (e) { /* then its text */ } }
          if (!got || !got.timed) got = App.read(area.value) || got;
          return () => App.receive(got);
        } catch (e) { bad.textContent = e.message; area.focus(); return false; }
      } });
  }

  // ── type a class ─────────────────────────────────────────────────────────
  const DAY = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  /** opts: { issue } fills in a course that had no time; { edit: id } changes one typed earlier. */
  function addClass(opts = {}) {
    const V = App.V, rec = opts.edit ? App.D.payload.courses.find(c => c.hand === opts.edit) : null, was = rec && rec.meetings[0], i = opts.issue;
    const input = (id, value, more = {}) => h("input", { class: "f", id, autocomplete: "off", value: value || null, ...more });
    const have = App.D && V.meetings.length;
    const f = {
      code: input("mCode", rec ? rec.code : i ? i.code : "", { placeholder: "e.g. MATH 1010U" }), title: input("mTitle", rec ? rec.title : i && i.title !== i.code ? i.title : ""),
      kind: input("mKind", was ? was.kind : i && i.kind ? i.kind : "Lecture", { list: "mKinds" }), room: input("mRoom", was && was.room),
      start: input("mStart", was && was.start_time, { type: "time" }), end: input("mEnd", was && was.end_time, { type: "time" }),
      from: input("mFrom", was ? was.start_date : have ? OC.isoDay(V.lo) : "", { type: "date" }), to: input("mTo", was ? was.end_date : have ? OC.isoDay(V.hi) : "", { type: "date" }),
    };
    const every = h("select", { class: "f", id: "mEvery" }, [1, 2, 3, 4].map(n => h("option", { value: n, selected: was && was.interval_weeks === n }, n === 1 ? "Every week" : `Every ${n} weeks`)));
    const days = DAY.map(d => h("input", { type: "checkbox", id: "mDay" + d, value: d, checked: !!was && was.days.includes(d) }));
    const bad = h("p", { class: "bad", id: "mBad", role: "alert" });
    const save = () => {
      const v = Object.fromEntries(Object.entries(f).map(([k, el]) => [k, el.value.trim()])), on = days.filter(x => x.checked).map(x => x.value);
      const code = v.code.toUpperCase().replace(/^([A-Z]{2,5})\s*(\d{3,4}[A-Z]?)$/, "$1 $2").replace(/\s+/g, " ");
      const miss = !code ? [f.code, "Give the course a code, like MATH 1010U."] : !on.length ? [days[0], "Pick the days it meets."]
        : !v.start ? [f.start, "Give its start time."] : !v.end ? [f.end, "Give its end time."] : v.end <= v.start ? [f.end, "It has to end after it starts."]
          : !v.from ? [f.from, "Give the day of its first class."] : !v.to ? [f.to, "Give the day of its last class."] : v.to < v.from ? [f.to, "The last class has to be on or after the first."]
            : OC.parseDate(v.to) - OC.parseDate(v.from) > 400 ? [f.to, "That’s over 400 days. One term at a time."] : null;
      bad.textContent = miss ? miss[1] : "";
      for (const el of [...Object.values(f), ...days]) el.toggleAttribute("aria-invalid", false);
      if (miss) { miss[0].setAttribute("aria-invalid", "true"); miss[0].focus(); return false; }
      const other = have && V.classes.find(c => c.m.code === code);
      const id = rec ? rec.hand : "h" + Date.now().toString(36) + Math.floor(Math.random() * 1e6).toString(36);
      const course = { hand: id, term: App.D && App.D.term || OI.termFromDate(v.from), code, title: v.title || (other && other.m.title) || code, crn: i && i.code === code ? i.crn : "",
        meetings: [{ kind: v.kind || "Class", start_date: v.from, end_date: v.to, start_time: v.start, end_time: v.end, days: on, room: v.room, location: v.room, interval_weeks: +every.value }] };
      App.saveClass(course, { issue: i, edit: !!rec });
      return true;
    };
    const again = rec || i ? null : b("Add, then another", () => {
      if (!save()) return;
      for (const k of ["room", "start", "end"]) f[k].value = "";
      days.forEach(x => { x.checked = false; });
      bad.textContent = "";
      f.kind.focus(); f.kind.select();
    });
    dialog({ title: rec ? "Change the class" : i ? `Add a time for ${i.code}` : "Add a class", key: rec || i ? null : "add", first: i ? "#mDayMon" : "#mCode",
      body: [h("div", { class: "row" }, field("Course code", f.code), field("Course name, if you like", f.title)), h("div", { class: "row" }, field("Type", f.kind), field("Room, if you like", f.room)),
        h("datalist", { id: "mKinds" }, ["Lecture", "Laboratory", "Tutorial", "Seminar"].map(x => h("option", { value: x }))),
        h("fieldset", {}, h("legend", { class: "why", text: "Days" }), h("div", { class: "daypick" }, days.map((x, k) => check(DAY[k], x)))),
        h("div", { class: "row" }, field("Starts", f.start), field("Ends", f.end), field("Repeats", every)), h("div", { class: "row" }, field("First class", f.from), field("Last class", f.to)), bad],
      foot: [primary(rec ? "Save" : "Add class"), again],
      submit: save });
  }

  // ── a class on the sheet ─────────────────────────────────────────────────
  const entryOf = uid => {
    const lines = App.V.ics.split("\r\n"), at = lines.indexOf("UID:" + uid) < 0 ? lines.findIndex(l => l.startsWith("UID:") && uid.startsWith(l.slice(4))) : lines.indexOf("UID:" + uid);
    return at < 1 ? "" : lines.slice(at - 1, lines.indexOf("END:VEVENT", at) + 1).join("\n");
  };
  function classDetails(e) {
    const m = e.m, c = App.V.classOf.get(e.id), hand = m.hand, many = c.members.some(x => x.endDate - x.startDate >= 7);
    const then = run => () => { d.close(true); run(); };
    const rem = App.D.reminder === null ? "" : Views.REMINDERS.find(x => x[0] === String(App.D.reminder))[1];
    const rep = many ? h("select", { class: "f", id: "rep", "aria-label": "Repeats", onchange: ev => { const n = +ev.target.value; d.close(true); App.repeat(c, n); } }, [1, 2, 3, 4].map(n => h("option", { value: n, selected: c.every === n }, n === 1 ? "Every week" : `Every ${n} weeks`))) : null;
    const d = dialog({ title: P.nameOf(m), first: ".x", body: [
      h("dl", { class: "facts" }, fact("When", `${P.longDay(e.day)}, ${P.span(e.s, e.until)}`), fact("Where", Views.roomOf(m)), fact("Course", m.title !== m.code ? m.title : ""), fact("Teacher", m.instructor), fact("CRN", m.crn),
        fact("Repeats", rep || (c.listed ? P.and(c.dates.map(P.shortDay)) : c.pattern)), fact("Reminder", rem)),
      h("div", { class: "sample" }, h("span", { class: "why", text: "In your calendar it says" }), h("b", { text: e.summary }), e.description ? h("span", { text: e.description }) : null, e.location ? h("span", { text: `At ${e.location}` }) : null),
      h("details", {}, h("summary", { text: "Its entry in the file" }), h("pre", { class: "raw", tabindex: "0", text: entryOf(e.uid) }))],
    foot: [b(`Leave out ${P.monthDay(e.day)}`, then(() => App.toggleDay(e.day))), b("Turn this class off", then(() => App.toggleClass(e.id))),
      hand ? [b("Change it", then(() => addClass({ edit: hand }))), b("Remove it", then(() => App.removeClass(hand, P.nameOf(m))))] : null] });
  }

  // ── another reading week ─────────────────────────────────────────────────
  function pickWeek(x) {
    const V = App.V, d = dialog({ title: "Which week is reading week?", body: h("div", { class: "picks" }, V.weeks.map(w => b(P.range(w.start, w.start + 4), () => { d.close(true); App.setRead(OC.isoDay(w.start)); }))),
      foot: [b("There isn’t one", () => { d.close(true); App.setRead("none"); })], first: ".picks .b" });
  }

  // ── a second file ────────────────────────────────────────────────────────
  function replaceOrAdd(run) {
    const d = dialog({ title: "You already have a schedule open", body: h("p", { text: "Replace it with this one, or add these classes to it?" }),
      foot: [b("Replace it", () => { d.close(true); run("replace"); }, { class: "b go" }), b("Add to it", () => { d.close(true); run("add"); })], first: "footer .b" });
  }

  // ── your own wording ─────────────────────────────────────────────────────
  const WORDS = { CourseCode: "Course code", CourseName: "Course name", Type: "Type", TypeShort: "Type, shortened", RoomCodeandNumber: "Building and room", RoomNumber: "Room number", BuildingCode: "Building code", BuildingName: "Building name", Campus: "Campus",
    Instructor: "Teacher", CRN: "CRN", Term: "Term code", Days: "Days", StartTime: "Start time", EndTime: "End time", StartDate: "First day", EndDate: "Last day", Location: "Full location", DefaultTitle: "Everything, as a title", DefaultDescription: "Everything, as notes" };
  function wording() {
    const on = App.V.classes.filter(c => c.on), m = (on[0] || App.V.classes[0]).m, bad = h("p", { class: "bad", id: "wBad", role: "alert" }), eg = h("div", { class: "sample", "aria-live": "polite" });
    const f = { title: h("input", { class: "f", id: "tTitle", autocomplete: "off", spellcheck: "false", value: App.style.title }), description: h("textarea", { class: "f", id: "tDesc", rows: "3", spellcheck: "false" }, App.style.description), location: h("input", { class: "f", id: "tLoc", autocomplete: "off", spellcheck: "false", value: App.style.location }) };
    let last = f.title;
    const now = () => Object.fromEntries(Object.entries(f).map(([k, el]) => [k, el.value]));
    const problem = () => {
      for (const [k, el] of Object.entries(f)) { try { OC.templateParts(el.value); el.removeAttribute("aria-invalid"); } catch (e) { el.setAttribute("aria-invalid", "true"); return [k, e.message]; } }
      try { on.forEach(c => c.members.forEach(x => OC.renderEvent(x, now()))); } catch (e) { return ["title", e.message]; }
      return null;
    };
    const show = () => {
      const p = problem();
      bad.textContent = p ? p[1] : "";
      if (p) return;
      const r = OC.renderEvent(m, now());
      eg.replaceChildren(h("span", { class: "why", text: `${P.nameOf(m)} would say` }), h("b", { text: r.title }), r.description ? h("span", { text: r.description }) : "", r.location ? h("span", { text: `At ${r.location}` }) : "",
        r.missing.length ? h("span", { class: "why", text: `Empty for this class: ${P.and(r.missing.map(x => WORDS[x].toLowerCase()))}.` }) : "");
    };
    for (const el of Object.values(f)) { el.addEventListener("focus", () => { last = el; }); el.addEventListener("input", show); }
    const put = h("select", { class: "f", id: "phSelect" }, OC.PLACEHOLDERS.map(x => h("option", { value: x }, WORDS[x])));
    dialog({ title: "What each event says", key: "wording", body: [field("Title", f.title), field("Notes", f.description), field("Location", f.location),
      h("div", { class: "row" }, field("Something from the class", put), h("div", { class: "fix acts" }, b("Put it in", () => {
        const a = last.selectionStart ?? last.value.length, z = last.selectionEnd ?? a, text = `{${put.value}}`;
        last.value = last.value.slice(0, a) + text + last.value.slice(z);
        last.focus(); last.setSelectionRange(a + text.length, a + text.length); show();
      }))), eg, bad], foot: [primary("Use this wording")],
    submit: () => { const p = problem(); if (p) { bad.textContent = p[1]; f[p[0]].focus(); return false; } const st = now(); return () => App.commit("Event wording changed", () => { App.style = st; }); } });
    show();
  }

  // ── the file ─────────────────────────────────────────────────────────────
  function raw() {
    const done = h("span", { role: "status" });
    dialog({ title: App.fileName("ics"), wide: true, body: [h("p", { class: "why", text: "Times in the file are in UTC. Your calendar shows them in Toronto time." }), h("pre", { class: "raw", tabindex: "0", text: App.V.ics.replace(/\r\n/g, "\n") })],
      foot: [b("Copy the text", async () => { try { await navigator.clipboard.writeText(App.V.ics); done.textContent = "Copied"; } catch (e) { done.textContent = "Couldn’t copy. Select the text and copy it yourself."; } }), done], first: "footer .b" });
  }
  function howToImport() {
    dialog({ title: "How to import the file", first: ".x", body: h("div", { class: "how2" }, Object.entries(Views.APPS).map(([k, v]) => h("section", {}, h("h3", { text: k }), h("ol", {}, v())))) });
  }

  return { paste, addClass, classDetails, pickWeek, replaceOrAdd, wording, raw, howToImport };
})();
