/* OTU Calendar, the page: the first visit, and the week with its questions or its file.
 * Everything shown is read from App.V, which js/proof.js works out. */
"use strict";
const Views = (() => {
  const { $, h, s, icon, menu } = SuiteUI;
  const P = OProof;
  const PAGE = "https://ssp.mycampus.ca/StudentRegistrationSsb/ssb/registrationHistory/registrationHistory?mepCode=UOIT";
  const ACADEMIC = "https://registrar.ontariotechu.ca/";
  const b = (text, run, more = {}) => h("button", { type: "button", class: "b", onclick: run, ...more }, text);
  const q = (text, run, more = {}) => h("button", { type: "button", class: "q", onclick: run, ...more }, text);
  const out = (href, text) => h("a", { href, target: "_blank", rel: "noopener noreferrer" }, text);
  const marks = () => ["m1", "m2", "m3", "m4"].map(c => h("i", { class: c, "aria-hidden": "true" }));
  const colour = c => ({ "--c": `var(--c${App.V.colors[c]})` });
  /** A course code never breaks across two lines. */
  const keep = text => String(text).replace(/\b([A-Z]{2,5}) (\d{3,4}[A-Z]?)\b/g, "$1\u00a0$2");
  const phone = () => document.documentElement.clientWidth <= 760;
  // a phone has nothing to press Ctrl S on, so it's told to copy the page instead
  const touch = () => phone() && matchMedia("(pointer: coarse)").matches;

  // ── the steps ────────────────────────────────────────────────────────────
  function steps() {
    const at = App.view === "add" ? 0 : App.V.ready ? 2 : 1;
    $("#steps").replaceChildren(...["Add your schedule", "Check the week", "Take the file"].map((t, i) =>
      h("li", { "aria-current": i === at ? "step" : null }, i < at ? icon("tick") : null,
        i === 0 && at ? h("button", { type: "button", "data-f": "step0", "aria-label": `${t}: import again or start over`, onclick: () => App.go("add") }, t) : t)));
  }

  // ── first visit, and Import again ────────────────────────────────────────
  function first() {
    const t = touch(), B = k => h("b", { text: k }), K = k => h("kbd", { text: k });
    const safari = /^((?!chrome|android|crios|fxios).)*safari/i.test(navigator.userAgent);
    const how = h("section", { class: "get" }, h("h2", { text: t ? "How to copy the page" : "How to save the page" }),
      h("ol", { class: "how" },
        h("li", {}, h("span", {}, "Open ", out(PAGE, "My course schedule"), ", sign in and choose your term.")),
        h("li", {}, h("span", {}, "Open ", B("Schedule Details"), ".")),
        h("li", {}, t ? h("span", {}, "Touch and hold any word, choose ", B("Select all"), ", then ", B("Copy"), ".")
          : h("span", {}, "Press ", K("Ctrl"), " ", K("S"), ", or ", K("⌘"), " ", K("S"), " on a Mac. Save it as ", B("Webpage, Complete"), " or ", B("Single File"), ". “HTML only” misses your courses.",
            safari ? " Safari can’t save this page whole, so paste its text instead." : null))));
    const trust = h("dl", { class: "trust" }, [
      ["Read", "Your courses, times, rooms, teachers and dates"],
      ["Ignored", t ? "Your name and student number" : "Your name and student number. The saved page has them, so delete it afterwards."],
      ["Kept", "Codes, titles, sections and class types, for GPA Tools. You can turn that off."],
      ["Uploaded", ["Nothing. ", out("https://github.com/areeb-ece/otucalendar", "The code is public.")]],
    ].map(([k, v]) => h("div", {}, h("dt", { text: k }), h("dd", {}, v))));
    const choose = (text, go) => b(text, App.choose, { class: go ? "b go" : "b", "data-f": "choose" });
    const sheet = h("div", { class: "proof empty", id: "drop" }, marks(),
      t ? null : h("div", { class: "ds", "aria-hidden": "true" }, P.DAYS.slice(0, 5).map(d => h("span", { text: d }))),
      h("div", { class: "mid" }, h("div", {},
        t ? null : h("h2", { text: App.busy ? "Reading your page" : "Drop your saved page here" }),
        App.error ? h("p", { class: "bad", role: "alert", id: "importError", text: App.error }) : null,
        t ? [b("Paste the page", Dialogs.paste, { class: "b go", "data-f": "paste" }), choose("Choose a saved file instead")]
          : [choose("Choose the file", true), b("Paste its text instead", Dialogs.paste, { "data-f": "paste" })])));
    const more = h("p", { class: "more" }, q("Try a made-up schedule", App.sample, { "data-f": "sample" }), q("Type classes by hand", () => Dialogs.addClass(), { "data-f": "hand" }), q("Open a saved .json", App.choose, { "data-f": "json" }));
    const back = App.D ? h("div", { class: "hand" }, h("p", { text: App.D.sample ? "The made-up schedule is still open." : `Your ${App.V.termName ? App.V.termName + " " : ""}schedule is still here.` }),
      h("div", { class: "acts" }, b("Back to the week", () => App.go("week"), { "data-f": "back" }), b("Start over", App.startOver, { "data-f": "over" }))) : null;
    const title = h("h1", { text: "Put your classes in Google, Apple or Outlook Calendar" });
    return t ? h("div", { class: "hi ph" }, title, back, how, sheet, more, trust)
      : h("div", { class: "hi" }, h("div", {}, title, back, sheet, more), h("section", {}, how, trust));
  }

  // ── the strip of weeks ───────────────────────────────────────────────────
  function mini(w) {
    const V = App.V, top = V.h0 * 60, H = (V.h1 - V.h0) * 60, cw = 60 / V.days;
    return s("svg", { viewBox: "0 0 60 46", preserveAspectRatio: "none", "aria-hidden": "true" },
      [...Array(V.days).keys()].flatMap(d => P.groups(w.events.filter(e => e.day === w.start + d)).flatMap(g => g.list.map(e => {
        const lw = (cw - 1.5) / g.n, r = s("rect", { x: d * cw + 0.8 + g.at.get(e) * lw, y: 2 + (e.s - top) / H * 42, width: lw - 0.3, height: (e.e - e.s) / H * 42 });
        r.style.setProperty("fill", `var(--c${V.colors[e.m.code]})`);
        return r;
      }))));
  }
  const weekOut = w => { const V = App.V, r = V.out.get(w.start); return r && [0, 1, 2, 3, 4].every(d => V.out.get(w.start + d) === r) ? r : ""; };
  const tagsAt = i => App.V.open.filter(x => x.week === i);
  const tag = n => h("span", { class: "tag", "aria-hidden": "true", text: String(n) });
  function strip() {
    const V = App.V;
    return h("div", { class: "term" + (V.weeks.length > 15 ? " many" : ""), role: "group", "aria-label": "Weeks of the term", vars: { "--n": V.weeks.length } }, V.weeks.map((w, i) => {
      const t = tagsAt(i), gone = weekOut(w);
      return h("button", { type: "button", "data-f": "w" + i, class: gone ? "out" : null, "aria-current": i === App.week ? "true" : null,
        "aria-label": `Week ${i + 1}, from ${P.monthDay(w.start)}${gone ? `, ${gone.toLowerCase()}` : ""}${t.length ? `, question ${P.and(t.map(x => String(x.n)))}` : ""}`, onclick: () => App.setWeek(i) },
      t.length ? h("span", { class: "tags", "aria-hidden": "true" }, t.map(x => tag(x.n))) : null, mini(w), P.shortDay(w.start));
    }));
  }

  // ── the week ─────────────────────────────────────────────────────────────
  const WIDE = n => (n > 2 ? 2 : n > 1 ? 1.3 : 1);
  /** How the week fits: the width of a normal day once the clash days have taken their share. */
  function fit(cols) {
    const w = Math.min(document.documentElement.clientWidth, 1560), side = w > 1240 ? 48 + 372 + 44 : w > 940 ? 48 + 310 + 28 : 48;
    const col = (w - side - 32) / cols.reduce((a, c) => a + c, 0);
    return { list: w <= 760 || col < 128, tight: col < 160 };
  }
  const roomOf = m => OC.roomLabel(m.buildingCode, m.room) || m.location;
  const blockName = e => [P.nameOf(e.m), P.span(e.s, e.until), roomOf(e.m), App.V.classOf.get(e.id).everyText].filter(Boolean).join(", ");
  function block(e, place) {
    const c = App.V.classOf.get(e.id), m = e.m, short = place && place.six && (place.n > 1 || e.e - e.s <= 150);
    const tall = place && e.e - e.s > 150;
    return h("button", { type: "button", "data-f": e.uid, "aria-label": blockName(e), onclick: () => Dialogs.classDetails(e),
      class: ["k", /^lec/i.test(P.kindOf(m)) ? "" : "part", c.everyText ? "alt" : "", place && place.n > 1 ? "nar" : "", place && place.h < 50 ? "sh" : "", tall ? "tall" : ""].filter(Boolean).join(" "),
      vars: { ...colour(m.code), ...(place ? place.at : {}) } },
    h("span", { class: "t" }, `${P.clock(e.s)} `, h("small", { text: `to ${P.clock(e.until)} ${P.half(e.until)}` })),
    h("span", {}, h("b", { text: m.code }), h("span", { class: "ty" }, ` ${short ? P.shortKind(P.kindOf(m)) : P.kindOf(m)}${c.everyText ? `, ${c.everyText}` : ""}`), h("span", { class: "rm", text: roomOf(m) })));
  }
  const clashAt = (g, day) => g.n < 2 ? null : App.V.open.find(x => x.clash && x.clash.weekday === OC.weekday(day) && g.list.every(e => x.ids.includes(e.id)));
  const dayButton = (d, day, text, more) => h("button", { type: "button", "data-f": "day" + d, "aria-label": `${P.DAYS[d]} ${P.monthDay(day)}, ${App.V.out.has(day) ? "put back" : "leave out"}`, onclick: () => App.toggleDay(day) }, text, " ", h("span", { text: more }));

  function week() {
    const V = App.V, w = V.weeks[App.week], days = [...Array(V.days).keys()];
    const G = days.map(d => ({ d, day: w.start + d, out: V.out.get(w.start + d) || "", g: P.groups(w.events.filter(e => e.day === w.start + d)) }));
    const cols = G.map(x => Math.max(1, ...x.g.map(g => WIDE(g.n)))), { list, tight } = fit(cols);
    App.list = list;
    const px = document.documentElement.clientWidth < 1000 || V.h1 - V.h0 > 10 ? 50 : 57;
    const whole = weekOut(w), today = OC.localOf(Date.now()).day, now = V.weekOf(today), t = tagsAt(App.week).filter(x => x.id === "read");
    const head = h("div", { class: "wk" + (list ? " aslist" : "") }, h("h1", {}, `Week ${App.week + 1}`, t.map(x => tag(x.n))),
      now >= 0 && now < V.weeks.length && now !== App.week ? b("This week", () => App.setWeek(now), { "data-f": "now" }) : null,
      App.week > 0 ? h("button", { type: "button", class: "b", "data-f": "prev", "aria-label": "Previous week", onclick: () => App.setWeek(App.week - 1) }, icon("left")) : null,
      App.week < V.weeks.length - 1 ? h("button", { type: "button", class: "b", "data-f": "next", "aria-label": "Next week", onclick: () => App.setWeek(App.week + 1) }, icon("right")) : null);
    const dayTag = day => tagsAt(App.week).filter(x => x.day === day).map(x => tag(x.n));
    if (list) return [head, h("ol", { class: "days", id: "days" }, whole ? h("li", {}, h("h2", {}, h("span", { text: `${whole}, left out` })), b("Put it back", () => App.weekBack(w.start), { "data-f": "wkback" }))
      : G.map(x => h("li", {}, h("h2", {}, dayButton(x.d, x.day, P.DAYS[x.d], P.monthDay(x.day)), dayTag(x.day)),
        x.out ? h("p", { text: `${x.out === "Left out" ? "Left out" : x.out + ", left out"}` }) : x.g.length ? x.g.map(g => {
          const hit = clashAt(g, x.day), ks = g.list.map(e => block(e));
          return hit ? h("div", { class: "both" }, h("p", {}, tag(hit.n), `These ${["", "", "two", "three", "four", "five"][g.list.length] || "classes"} overlap`), ks) : ks;
        }) : h("p", { text: "No classes" }))))];
    const at = (s0, e0, x, n) => ({ "--s": (s0 - V.h0 * 60) / 60, "--d": (e0 - s0) / 60, "--x": x / n, "--w": 1 / n });
    const ghosts = App.ghosts && App.ghosts.week === App.week ? App.ghosts.events : [];
    const grid = h("div", { class: "grid" + (tight ? " tight" : "") + (App.fresh ? " in" : ""), vars: { "--cols": cols.map(c => `minmax(0,${c}fr)`).join(" "), "--h": px + "px", "--hrs": V.h1 - V.h0 } },
      G.map(x => h("div", { class: "dh" }, dayButton(x.d, x.day, tight && V.days < 6 ? P.DAYS[x.d].slice(0, 3) : V.days > 6 ? P.DAYS[x.d].slice(0, 3) : P.DAYS[x.d], V.days > 5 ? String(OC.ymd(x.day).d) : P.shortDay(x.day)), dayTag(x.day))),
      G.map(x => {
        const bye = ghosts.filter(e => e.day === x.day);
        return h("div", { class: `day d${x.d}${x.out ? " out" : ""}${px < 57 ? " lo" : ""}${x.out && ghosts.length ? " new" : ""}` },
          x.out && (!whole || x.d === 2) ? h("p", {}, h("span", { text: x.out })) : null,
          x.g.map(g => {
            const hit = clashAt(g, x.day), s0 = Math.min(...g.list.map(e => e.s));
            return [g.list.map(e => block(e, { n: g.n, six: V.days > 5, h: (e.e - e.s) / 60 * px, at: at(e.s, e.e, g.at.get(e), g.n) })),
              hit ? h("div", { class: "hit", vars: { "--s": (s0 - V.h0 * 60) / 60, "--d": (g.end - s0) / 60 } }, tag(hit.n)) : null];
          }),
          P.groups(bye).map(g => g.list.map(e => { const k = block(e, { n: g.n, six: V.days > 5, h: 60, at: at(e.s, e.e, g.at.get(e), g.n) }); k.classList.add("bye"); k.setAttribute("aria-hidden", "true"); k.tabIndex = -1; k.addEventListener("animationend", () => k.remove()); return k; })));
      }));
    return [head, h("div", { class: "proof" }, marks(), grid)];
  }

  // ── turning classes off ──────────────────────────────────────────────────
  function panels() {
    const V = App.V;
    const d = h("details", { class: "list", id: "list", open: App.listOpen, ontoggle: e => { App.listOpen = e.target.open; } }, h("summary", { "data-f": "list", text: "Turn a class off, or add one" }),
      h("div", { class: "pan" + (V.codes.length > 4 ? " fit" : "") }, V.codes.map(code => h("section", { vars: colour(code) }, h("h3", { text: code }),
        (t => t && t !== code ? h("p", { text: t }) : null)((V.classes.find(c => c.m.code === code) || { m: {} }).m.title),
        V.classes.filter(c => c.m.code === code).map(c => h("label", {},
          h("input", { type: "checkbox", "data-f": "on" + c.id, checked: c.on, onchange: () => App.toggleClass(c.id) }),
          h("span", {}, h("b", { text: P.kindOf(c.m) }), `${P.and(c.m.days.map(x => P.DAYS[x].slice(0, 3)))}, ${P.span(c.m.startTime, c.m.endTime)}${c.pattern ? `, ${c.pattern}` : ""}`, c.on ? h("span", { class: "sr", text: `, ${P.classes(c.n)}` }) : null)))))),
      b("Add a class", () => Dialogs.addClass(), { "data-f": "add" }));
    return d;
  }

  // ── the questions ────────────────────────────────────────────────────────
  function question(x, i) {
    const act = ([v, label]) => b(label, e => App.answer(x, v, e.currentTarget), { "data-f": `a:${x.id}:${v}`, "aria-haspopup": v === "off" ? "menu" : v === "pick" || v === "add" ? "dialog" : null });
    let dates = null;
    if (x.kind === "dates") {
      const from = h("input", { class: "f", type: "date", id: "fFrom" }), to = h("input", { class: "f", type: "date", id: "fTo" }), bad = h("p", { class: "bad", role: "alert" });
      dates = [h("div", { class: "two" }, SuiteUI.field("First class", from), SuiteUI.field("Last class", to)), bad,
        h("div", { class: "do" }, b("Use these dates", () => {
          const miss = !from.value ? [from, "Give the day of the first class."] : !to.value ? [to, "Give the day of the last class."] : to.value < from.value ? [to, "The last class has to be after the first."]
            : OC.parseDate(to.value) - OC.parseDate(from.value) > 400 ? [to, "That’s over 400 days. One term at a time."] : null;
          bad.textContent = miss ? miss[1] : "";
          if (miss) { miss[0].focus(); return; }
          App.commit("Dates added", D => { D.dates = { start: from.value, end: to.value }; });
        }, { "data-f": "dates" }), x.opts.map(act))];
    }
    return h("li", { class: i ? "wait" : null, "data-q": x.id }, h("span", { class: "tag" }, h("span", { class: "sr", text: "Question " }), String(x.n)),
      h("div", {}, h("h3", { tabindex: "-1", text: keep(x.title) }), x.text || x.link ? h("p", {}, keep(x.text), x.link ? [" The ", out(ACADEMIC, "academic calendar"), " lists it."] : null) : null,
        dates || h("div", { class: "do" }, x.opts.map(act))));
  }

  /** "Leave out another day", and every answer given so far. */
  function answers() {
    const V = App.V, done = V.questions.filter(x => x.answer);
    const days = Object.entries(App.D.days).filter(([iso, v]) => v === "out" && V.out.get(OC.parseDate(iso)) === "Left out").map(([iso]) => OC.parseDate(iso)).sort((a, b) => a - b);
    const field = h("input", { class: "f", id: "another", autocomplete: "off", "data-f": "another", placeholder: `e.g. ${P.shortDay(V.lo + 53 > V.hi ? V.lo : V.lo + 53)}`, "aria-describedby": "anotherRead", value: App.typing || null });
    const read = h("ul", { class: "read", id: "anotherRead", "aria-live": "polite" });
    const show = () => {
      App.typing = field.value;
      const items = P.readDates(field.value, V);
      field.toggleAttribute("aria-invalid", false);
      if (items.some(x => x.bad)) field.setAttribute("aria-invalid", "true");
      read.replaceChildren(...items.map(x => h("li", { class: x.bad ? "bad" : null }, x.bad ? `“${x.text}” ${x.bad}.` : x.options ? `${x.text}: ${x.options.map(P.longDay).join(" or ")}?`
        : `${x.from === x.to ? P.longDay(x.from) : P.range(x.from, x.to)}, ${P.classes(V.events.filter(e => e.day >= x.from && e.day <= x.to).length).replace(/^0 /, "no ")}`)));
    };
    field.addEventListener("input", show);
    const form = h("form", { novalidate: true, onsubmit: e => { e.preventDefault(); App.leaveOut(field); } },
      SuiteUI.field(done.length || days.length ? "Another day to leave out" : "Day or days to leave out", field), h("button", { class: "b", "data-f": "leave" }, "Leave out"),
      SuiteUI.field("Or pick one", h("input", { class: "f", type: "date", id: "pickDay", "data-f": "pickday", min: OC.isoDay(V.lo), max: OC.isoDay(V.hi), onchange: e => { if (e.target.value) { const n = OC.parseDate(e.target.value); if (!V.out.has(n)) App.toggleDay(n); } } })),
      read);
    const d = h("details", { class: "ans", id: "ans", open: App.ansOpen, ontoggle: e => { App.ansOpen = e.target.open; } },
      h("summary", { "data-f": "ans", text: done.length ? "Change an answer, or leave out another day" : "Leave out another day" }),
      h("ul", {}, done.map(x => h("li", {}, h("span", { text: x.done }), q("Change", () => App.reopen(x), { "data-f": "un" + x.id, "aria-label": `Change: ${x.done}` }))),
        P.runs(days).map(([a, z]) => h("li", {}, h("span", { text: `${P.range(a, z)} left out` }), q("Put back", () => App.putBack(a, z), { "data-f": "back" + a, "aria-label": `Put back ${P.range(a, z)}` })))),
      form);
    if (App.typing) show();
    return d;
  }

  // ── the file ─────────────────────────────────────────────────────────────
  const REMINDERS = [["", "None"], ["0", "At the start"], ["5", "5 minutes before"], ["10", "10 minutes before"], ["15", "15 minutes before"], ["30", "30 minutes before"], ["60", "60 minutes before"]];
  const SAYS = [["Minimal", "Course and type"], ["Room in location", "Course, type and room"], ["Full details", "Everything"], ["own", "Your own wording"]];
  const styleName = () => Object.keys(OC.PRESETS).find(k => ["title", "description", "location"].every(f => OC.PRESETS[k][f] === App.style[f])) || "own";
  const select = (id, list, value, run) => h("select", { class: "f", id, "data-f": id, onchange: e => run(e.target.value, e.target) }, list.map(([v, t]) => h("option", { value: v, selected: String(v) === String(value) }, t)));
  const APPS = {
    Google: () => [h("li", {}, "On a computer, open ", out("https://calendar.google.com/calendar/r/settings/export", "Settings, Import & export"), "."), h("li", { text: "Choose the .ics file, and a new calendar made for it." }), h("li", { text: "Press Import." })],
    Apple: () => [h("li", { text: "Open the .ics file." }), h("li", { text: "When Calendar asks where to put it, choose New Calendar." })],
    Outlook: () => [h("li", { text: "Open Calendar, then Add calendar." }), h("li", { text: "Choose Create blank calendar, and name it." }), h("li", { text: "Choose Upload from file, the .ics file, and that calendar." })],
  };
  function into() {
    return h("div", { class: "into", id: "into" }, h("h3", { text: "How to import it" }), h("div", { class: "do" }, Object.keys(APPS).map(k => b(k, () => { App.how = App.how === k ? "" : k; render(); }, { "aria-pressed": String(App.how === k), "data-f": "how" + k }))),
      App.how ? h("ol", {}, APPS[App.how]()) : null);
  }
  function take() {
    const V = App.V, D = App.D;
    if (!V.count) return [h("h2", { class: "lead", tabindex: "-1", text: "There’s nothing to put in the file" }), h("p", { class: "gone", text: V.error ? `The event wording can’t be used: ${V.error}` : V.without.length ? keep(`Every class is out: ${P.and(V.without)}.`) : "No class has a day and a time." }), h("div", { class: "take" }, b("Add a class", () => Dialogs.addClass(), { "data-f": "add0" }))];
    return [h("h2", { class: "lead", tabindex: "-1", text: `${P.classes(V.count)}, ready to download` }),
      V.without.length ? h("p", { class: "gone", text: keep(`Without ${P.and(V.without)}.`) }) : null,
      h("div", { class: "take" },
        h("div", { class: "two" }, SuiteUI.field("Reminder", select("rm", REMINDERS, D.reminder === null ? "" : D.reminder, (v, el) => App.commit(`Reminder: ${el.selectedOptions[0].textContent.toLowerCase()}`, x => { x.reminder = v === "" ? null : +v; }))),
          SuiteUI.field("Calendar name", h("input", { class: "f", id: "cn", "data-f": "cn", autocomplete: "off", value: V.name, onchange: e => { const v = e.target.value.trim(); App.commit(`Calendar name: ${v || V.termName || "Ontario Tech courses"}`, x => { x.name = v || null; }); } }))),
        h("div", {}, SuiteUI.field("Each event says", select("says", SAYS, styleName(), (v, el) => { if (v === "own") { el.value = styleName(); Dialogs.wording(); } else App.commit(`Each event says: ${el.selectedOptions[0].textContent.toLowerCase()}`, () => { App.style = { ...OC.PRESETS[v] }; }); })),
          styleName() === "own" ? q("Edit the wording", () => Dialogs.wording(), { "data-f": "wording" }) : null),
        h("button", { type: "button", class: "b go", id: "dl", "data-f": "dl", onclick: App.downloadIcs }, "Download calendar file"),
        App.got ? into() : null,
        h("p", { class: "snap" }, h("b", { text: "This file won’t update itself." }), " Import it into its own calendar. If your schedule changes, delete that calendar and import a new file."),
        h("div", { class: "do" }, b("Save a picture", () => Picture.open(), { "data-f": "pic" }),
          h("button", { type: "button", class: "b", id: "more", "data-f": "more", "aria-haspopup": "menu", "aria-expanded": "false", onclick: e => menu(e.currentTarget, [{ label: "How to import the file", run: Dialogs.howToImport }, { label: "Save a copy (.json)", run: App.downloadJson }, { label: "See the raw file", run: Dialogs.raw }], { start: true }) }, "More", icon("down"))),
        App.terms.length ? SuiteUI.check("Keep these courses for GPA Tools", h("input", { type: "checkbox", id: "gpa", "data-f": "gpa", checked: App.sharing, onchange: e => App.share(e.target.checked) })) : null,
        D.sample ? null : SuiteUI.check("Keep this schedule here, with its rooms and dates, for next time", h("input", { type: "checkbox", id: "keep", "data-f": "keep", checked: App.kept, onchange: e => App.keep(e.target.checked) })))];
  }

  function side() {
    const V = App.V, n = V.open.length;
    return h("aside", { class: "side" + (n ? " asking" : ""), id: "side", "aria-label": n ? "Before you download" : "The calendar file" },
      n ? [h("h2", { class: "lead", tabindex: "-1", text: `${P.plural(n, "question")} left` }), h("ol", { class: "asks" }, V.open.map(question))] : take(),
      V.meetings.length ? answers() : null);
  }

  function bar() {
    const el = $("#bar"), V = App.V, n = App.view === "week" ? V.open.length : 0, on = App.view === "week" && (n || V.count);
    el.hidden = !on;
    document.body.classList.toggle("has-bar", !!on);
    if (!on) { el.replaceChildren(); return; }
    el.replaceChildren(...(n ? [h("span", { text: `${P.plural(n, "question")} left` }), b("Next question", () => { $("#side").scrollIntoView({ block: "start" }); const t = $(".asks h3"); if (t) t.focus({ preventScroll: true }); }, { class: "b go", "data-f": "bar" })]
      : [b("Download file", App.downloadIcs, { class: "b go", "data-f": "bar" })]));
  }

  const nothing = () => h("div", { class: "proof empty" }, marks(), h("div", { class: "mid" }, h("div", {}, h("h2", { text: "No class here has a time yet" }), b("Add a class", () => Dialogs.addClass(), { "data-f": "add" }))));

  // ── drawing it, keeping the keyboard where it was ────────────────────────
  function render() {
    const at = document.activeElement, key = at && at.dataset ? at.dataset.f : "", inSide = at && at.closest && !!at.closest("#side");
    const x = $(".term") ? $(".term").scrollLeft : 0, y = scrollY;
    steps();
    const main = $("#main"), V = App.V;
    if (App.view === "add") main.replaceChildren(first());
    else main.replaceChildren(h("div", { class: "cols" }, side(), h("div", { class: "left" }, V.meetings.length ? [strip(), week(), panels()] : nothing())));
    bar();
    $("#safe").hidden = App.view === "add";
    document.title = App.view === "week" && V.termName ? `${V.termName}, OTU Calendar` : "OTU Calendar";
    const live = App.view !== "week" ? "" : V.open.length ? `${P.plural(V.open.length, "question")} left` : V.count ? `${P.classes(V.count)}, ready to download` : "Nothing to put in the file";
    if ($("#live").textContent !== live) $("#live").textContent = live;
    const term = $(".term"), cur = term && term.querySelector("[aria-current]");
    if (term && phone()) { term.scrollLeft = x; if (cur && (cur.offsetLeft < x || cur.offsetLeft + cur.offsetWidth > x + term.clientWidth)) term.scrollLeft = cur.offsetLeft - 120; }
    scrollTo(0, y);
    if (key) {
      const same = [...document.querySelectorAll("[data-f]")].find(e => e.dataset.f === key && e.offsetParent !== null);
      const next = same || (inSide ? $(".asks h3") || $(".lead") : null);
      if (next) next.focus({ preventScroll: !!same });
    }
  }
  return { render, steps, into, APPS, REMINDERS, roomOf, colour, marks, b, q, phone, touch };
})();
