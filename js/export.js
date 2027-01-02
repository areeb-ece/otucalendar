/* OTU Calendar, Save a picture: the schedule as a PNG or an SVG. It ends up on lock screens and in
 * group chats, so it says whose term it is, what was left out and where it came from. Built from
 * App.V, like the page; js/image.js draws it. */
"use strict";
const Picture = (() => {
  const { $, h, dialog, field, check, download, say } = SuiteUI;
  const P = OProof, I = OImage, SITE = "areeb-ece.github.io/otucalendar";
  const WARN = "Not an official Ontario Tech schedule; check yours for changes.";
  // the dialog's choices, kept for the visit
  const O = { scope: "term", shape: "wide", theme: "", off: [], rooms: true, table: true, list: null, format: "png", scale: 3 };

  // ── colours: the page's own tokens, in light or dark ─────────────────────
  function palette(theme) {
    const root = document.documentElement, was = root.getAttribute("data-theme");
    root.setAttribute("data-theme", theme);
    const cs = getComputedStyle(root), v = k => cs.getPropertyValue("--" + k).trim();
    const c = Object.fromEntries(["paper", "sheet", "ink", "ink-2", "hair", "edge", "on-c"].map(k => [k, v(k)]));
    c.c = [...Array(8).keys()].map(i => v("c" + i));
    if (was === null) root.removeAttribute("data-theme"); else root.setAttribute("data-theme", was);
    const rgb = x => [1, 3, 5].map(i => parseInt(x.slice(i, i + 2), 16));
    c.mix = (a, b, t) => { const q = rgb(b); return "#" + rgb(a).map((n, i) => Math.round(n * t + q[i] * (1 - t)).toString(16).padStart(2, "0")).join(""); };
    c.edgeOf = x => (theme === "dark" ? x : c.mix(x, "#13213A", 0.5));
    return c;
  }

  // ── blocks ───────────────────────────────────────────────────────────────
  const T = (x, y, text, size, color, more = {}) => ({ t: "text", x, y, text, size, color, ...more });
  /** Lines that fit a width, in order: [{ text, size, weight, st }] on a block, clipped by height. */
  function face(ops, C, x, y, w, hh, b, o) {
    const fill = C.c[b.color], part = !b.lecture, ink = part ? C.ink : C["on-c"];
    ops.push({ t: "rect", x, y, w, h: hh, r: 2, fill: part ? C.mix(fill, C.sheet, 0.3) : fill });
    ops.push({ t: "rect", x, y, w, h: hh, r: 2, stroke: C.edgeOf(fill), sw: 1.5, dash: b.every ? [4, 3] : null });
    // the widest cut of the type in which the code fits whole; only then smaller type
    const pad = o.small || w < 90 ? 4 : 7, inner = w - 2 * pad, CUTS = ["condensed", "extra-condensed", "ultra-condensed"];
    let z = o.small ? 11 : 13.5;
    const st = CUTS.find(c => I.measure(b.code, z, 650, c) <= inner) || CUTS[2];
    while (z > 7 && I.measure(b.code, z, 650, st) > inner) z -= 0.5;
    let big = o.small ? 14 : hh < 46 ? 16 : 21;
    while (big > 8 && I.measure(P.clock(b.s), big, 600, st) > inner) big -= 0.5;
    while (z > 7.5 && big * 1.05 + z * 1.2 > hh - 4) { z -= 0.5; big = Math.max(z, big - 1); } // a short class still has its code
    const line = (l, size) => ({ size, h: size * 1.2, ...l }), kind = o.small ? P.shortKind(b.kind) : b.kind;
    const time = [{ text: P.clock(b.s), weight: 600 }, { text: ` to ${P.clock(b.until)} ${P.half(b.until)}`, size: z - 1 }];
    if (I.measureParts(time, big, 400, st) > inner) time.pop();
    const one = [{ text: b.code, weight: 650 }, { text: ` ${kind}` }], text = s => lines(s, inner, z, st).map(x => line({ text: I.fit(x, inner, z, 400, st) }, z));
    const all = [{ ...line({ parts: time }, big), h: big * 1.05 }, ...(I.measureParts(one, z, 400, st) <= inner ? [line({ parts: one }, z)] : [line({ parts: [one[0]] }, z), ...text(kind)]),
      ...(b.every ? text(b.every) : []), ...(o.rooms && b.room ? text(b.room) : [])];
    let ty = y + 2, room = hh - 4;
    for (const l of all) {
      if (l.h > room) break;
      ty += l.h; room -= l.h;
      ops.push({ t: "text", x: x + pad, y: ty - l.size * 0.16, size: l.size, color: ink, st, ...(l.parts ? { parts: l.parts } : { text: l.text }) });
    }
  }
  const marks = (ops, C, x, y, w, hh) => {
    for (const [a, b, i, j] of [[x, y, -1, -1], [x + w, y, 1, -1], [x, y + hh, -1, 1], [x + w, y + hh, 1, 1]]) ops.push({ t: "path", d: `M${a + i * 5},${b + j * 20} V${b + j * 5} M${a + i * 20},${b + j * 5} H${a + i * 5}`.replace(/M(\S+),(\S+) V(\S+) M(\S+),(\S+) H(\S+)/, "M$1,$2 V$3 M$4,$5 H$6"), stroke: C.ink, sw: 1 });
  };

  /** How wide each day is: a day with classes side by side gets more, as on the page. */
  const widths = groups => groups.map(gs => Math.max(1, ...gs.map(q => (q.n > 2 ? 2 : q.n > 1 ? 1.3 : 1))));

  /** The proof. sheet = { start (or null for the whole term), blocks }; returns its height. */
  function proof(ops, C, x, y, w, sheet, g, o) {
    const n = g.days, groups = [...Array(n).keys()].map(d => P.groups(sheet.blocks.filter(b => b.d === d)));
    const fr = widths(groups), sum = fr.reduce((a, b) => a + b, 0), top = o.small ? 24 : 40, H = top + (g.h1 - g.h0) * g.px + (o.small ? 4 : 8);
    ops.push({ t: "rect", x, y, w, h: H, fill: C.sheet });
    let cx = x;
    const out = d => (sheet.start === null ? "" : App.V.out.get(sheet.start + d) || ""), whole = sheet.start !== null && [0, 1, 2, 3, 4].every(d => out(d) && out(d) === out(0));
    const labels = [];
    groups.forEach((gs, d) => {
      const cw = w * fr[d] / sum, y0 = y + top, name = o.small || cw < 110 ? P.DAYS[d].slice(0, 3) : P.DAYS[d];
      if (out(d)) {
        ops.push({ t: "path", d: I.hatch(cx, y0, cw, H - top, 9), stroke: C.hair, sw: 1 });
        if (!whole || d === 2) labels.push([cx + cw / 2, y0 + (H - top) * 0.4, out(d), whole ? w : cw - 6]);
      }
      if (d) ops.push({ t: "path", d: `M${cx},${y0} V${y + H}`, stroke: C.hair, sw: 1 });
      ops.push({ t: "text", x: cx + (o.small ? 4 : 8), y: y + (o.small ? 16 : 26), size: o.small ? 11 : 16, color: C.ink, parts: [{ text: name, weight: 650 }, ...(sheet.start === null ? [] : [{ text: ` ${o.small ? OC.ymd(sheet.start + d).d : P.shortDay(sheet.start + d)}`, color: C["ink-2"] }])] });
      for (const q of gs) for (const b of q.list) {
        const bw = cw / q.n;
        face(ops, C, cx + q.at.get(b) * bw + 2, y0 + (b.s / 60 - g.h0) * g.px, bw - 4, (b.e - b.s) / 60 * g.px - 2, b, o);
      }
      cx += cw;
    });
    ops.push({ t: "path", d: `M${x},${y + top} H${x + w}`, stroke: C.ink, sw: o.small ? 1.5 : 2 });
    for (const [lx, ly, text, lw] of labels) lines(text, lw - 8, o.small ? 11 : 15).forEach((l, i) => {
      const z = o.small ? 11 : 15, tw = I.measure(l, z, 650) + 10, y1 = ly + i * z * 1.5;
      ops.push({ t: "rect", x: lx - tw / 2, y: y1 - z, w: tw, h: z * 1.6, fill: C.sheet }, T(lx, y1 + z * 0.18, l, z, C.ink, { weight: 650, anchor: "middle" }));
    });
    return H;
  }

  /** The day list, for the tall picture. Returns where it ends. */
  function dayList(ops, C, x, y, w, sheet, g, o) {
    for (let d = 0; d < g.days; d++) {
      const blocks = sheet.blocks.filter(b => b.d === d).sort((a, b) => a.s - b.s || a.e - b.e), out = sheet.start === null ? "" : App.V.out.get(sheet.start + d) || "";
      if (!blocks.length && !out && (sheet.start === null || d > 4)) continue;
      ops.push({ t: "text", x, y: y + 16, size: 15, color: C.ink, parts: [{ text: P.DAYS[d], weight: 650 }, ...(sheet.start === null ? [] : [{ text: ` ${P.monthDay(sheet.start + d)}` }]), ...(blocks.length ? [] : [{ text: out ? `: ${out === "Left out" ? "left out" : out}` : ": no classes", color: C["ink-2"] }])] });
      y += 23;
      for (const b of blocks) {
        const fill = C.c[b.color], ink = b.lecture ? C["on-c"] : C.ink, two = (o.rooms && b.room) || b.every, hh = two ? 43 : 34;
        ops.push({ t: "rect", x, y, w, h: hh, r: 2, fill: b.lecture ? fill : C.mix(fill, C.sheet, 0.3) }, { t: "rect", x, y, w, h: hh, r: 2, stroke: C.edgeOf(fill), sw: 1.5, dash: b.every ? [4, 3] : null });
        ops.push(T(x + 9, y + 21, P.clock(b.s), 20, ink, { weight: 600 }), T(x + 9, y + 34, `to ${P.clock(b.until)} ${P.half(b.until)}`, 11, ink));
        ops.push({ t: "text", x: x + 92, y: y + (two ? 18 : 22), size: 14, color: ink, parts: [{ text: b.code, weight: 650 }, { text: ` ${b.kind}` }] });
        if (two) ops.push(T(x + 92, y + 34, I.fit([b.every, o.rooms && b.room].filter(Boolean).join(", "), w - 100, 13), 13, ink));
        y += hh + 5;
      }
      y += 9;
    }
    return y - 9;
  }

  // ── what goes in it ──────────────────────────────────────────────────────
  const scopes = () => [["term", "Whole term"], ["week", `Week ${App.week + 1}`], ["all", `All ${App.V.weeks.length} weeks`]];
  const onCodes = () => App.V.codes.filter(c => App.V.classes.some(x => x.on && x.m.code === c));
  const listed = o => (o.list === null ? o.scope !== "week" : o.list);
  function spec(o) {
    const V = App.V, C = palette(o.theme || (SuiteTheme.isDark() ? "dark" : "light"));
    const codes = onCodes().filter(c => !o.off.includes(c));
    if (!codes.length) throw new Error("Tick at least one course.");
    const mine = V.classes.filter(c => c.on && codes.includes(c.m.code)), byId = new Map(mine.map(c => [c.id, c]));
    const base = c => ({ code: c.m.code, color: c.color, lecture: /^lec/i.test(P.kindOf(c.m)), kind: P.kindOf(c.m) });
    const term = { start: null, blocks: mine.flatMap(c => c.m.days.map(d => ({ ...base(c), d, s: c.m.startTime, e: c.m.endTime < c.m.startTime ? 1440 : c.m.endTime, until: c.m.endTime,
      every: c.every > 1 ? `every ${c.every} weeks from ${P.shortDay(c.dates.find(n => OC.weekday(n) === d && !V.out.has(n)) ?? c.first)}` : c.everyText || (c.pattern ? c.pattern : ""), room: c.rooms.join(" / ") }))) };
    const wk = w => ({ start: w.start, blocks: w.events.filter(e => byId.has(e.id)).map(e => ({ ...base(byId.get(e.id)), d: OC.weekday(e.day), s: e.s, e: e.e, until: e.until, every: byId.get(e.id).everyText, room: Views.roomOf(e.m) })) });
    const sheets = o.scope === "term" ? [term] : o.scope === "week" ? [wk(V.weeks[App.week])] : V.weeks.map(wk);
    const all = sheets.flatMap(s => s.blocks), days = Math.max(5, ...term.blocks.map(b => b.d + 1));
    const h0 = all.length ? Math.floor(Math.min(...all.map(b => b.s)) / 60) : 8, h1 = all.length ? Math.max(h0 + 4, Math.ceil(Math.max(...all.map(b => b.e)) / 60)) : 17;
    const tall = o.shape === "tall" && o.scope !== "all", many = o.scope === "all";
    const evs = V.events.filter(e => byId.has(e.id)), w0 = V.weeks[App.week], yr = a => OC.ymd(a).y;
    const title = V.termName || "My classes";
    const sub = o.scope === "week" ? `Week ${App.week + 1}, ${P.range(w0.start, w0.start + days - 1)}` : evs.length ? `${P.monthDay(evs[0].day)} to ${P.monthDay(evs[evs.length - 1].day)}${V.termName ? "" : `, ${yr(evs[0].day)}`}` : "";

    const draw = W => {
      const ops = [], pad = tall ? 24 : 40, w = W - 2 * pad;
      let y = tall ? 52 : 62;
      ops.push(T(pad, y, title, 34, C.ink, { weight: 650 }));
      y += 26;
      if (sub) ops.push(T(pad, y, sub, 17, C["ink-2"]));
      y += tall ? 20 : 40;
      if (many) {
        const per = days > 5 ? 2 : 3, gap = 24, sw = (w - gap * (per - 1)) / per;
        let rowH = 0;
        sheets.forEach((s, i) => {
          const sx = pad + (i % per) * (sw + gap);
          ops.push(T(sx, y, `Week ${i + 1}`, 14, C.ink, { weight: 650 }));
          rowH = proof(ops, C, sx, y + 8, sw, s, { days, h0, h1, px: 34 }, { ...o, small: true });
          if (i % per === per - 1 || i === sheets.length - 1) y += rowH + 38;
        });
        y -= 18;
      } else if (tall) y = dayList(ops, C, pad, y, w, sheets[0], { days }, o);
      else { const H = proof(ops, C, pad, y, w, sheets[0], { days, h0, h1, px: 57 }, o); marks(ops, C, pad, y, w, H); y += H + 24; }

      // dates: one row per class that doesn't meet every week, one for what was left out
      if (o.table && o.scope === "term") {
        const rows = mine.filter(c => c.everyText && c.dates.length > 1).map(c => [`${c.m.code} ${P.kindOf(c.m)}`, byMonth(c.dates.filter(n => !V.out.has(n)))]);
        const gone = outRuns().map(([a, z, why]) => `${why === "Left out" ? "" : why + ", "}${P.range(a, z)}`);
        if (gone.length) rows.push(["No classes", gone.join("; ")]);
        if (rows.length) y = table(ops, C, pad, y + 18, w, rows, tall);
      }
      if (listed(o)) {
        const names = codes.map(c => [c, (mine.find(x => x.m.code === c).m.title || "").replace(c, "").trim()]);
        y = courses(ops, C, pad, y + 22, w, names, tall);
      }
      const by = [`Made by areeb, ${SITE}`];
      const foot = tall || I.measure(WARN, 13) + I.measure(by[0], 13) > w - 40;
      return { ops, pad, y, W, foot, fh: foot ? 62 : 44, by: by[0] };
    };
    const share = Math.max(...sheets.map(s => widths([...Array(days).keys()].map(d => P.groups(s.blocks.filter(b => b.d === d)))).reduce((a, b) => a + b, 0)));
    let W = tall ? 480 : many ? 1480 : Math.max(1040, Math.round(share * 168) + 80), r = draw(W);
    if (tall) for (let i = 0; i < 40 && r.y + r.fh > W * 16 / 9; i++) { W += 24; r = draw(W); }
    const H = tall ? Math.round(W * 16 / 9) : Math.round(r.y + r.fh), fy = H - r.fh + 12;
    r.ops.push({ t: "path", d: `M${r.pad},${fy} H${W - r.pad}`, stroke: C.ink, sw: 1 });
    const z = 13, warn = I.wrap(WARN, W - 2 * r.pad, tall ? 12 : z, 400, 1)[0];
    r.ops.push(T(r.pad, fy + 20, warn, tall ? 12 : z, C["ink-2"]));
    r.ops.push(r.foot ? T(r.pad, fy + 37, r.by, tall ? 12 : z, C["ink-2"]) : T(W - r.pad, fy + 20, r.by, z, C["ink-2"], { anchor: "end" }));
    return { width: W, height: H, bg: C.paper, ops: r.ops };
  }
  /** "Jan 15, 29, Feb 12, 26" */
  const byMonth = days => days.map((n, i) => (i && OC.ymd(days[i - 1]).m === OC.ymd(n).m ? String(OC.ymd(n).d) : P.shortDay(n))).join(", ");
  function outRuns() {
    const V = App.V, used = d => V.classes.some(c => c.on && c.dates.includes(d)), runs = [];
    for (const d of [...V.out.keys()].sort((a, b) => a - b)) {
      const why = V.out.get(d), last = runs[runs.length - 1];
      if (d < V.lo || d > V.hi || (why === "Reading week" ? OC.weekday(d) > 4 : !used(d))) continue;
      if (last && last[1] === d - 1 && last[2] === why) last[1] = d; else runs.push([d, d, why]);
    }
    return runs;
  }
  /** Text broken into lines of a width, without cutting any of it. */
  function lines(text, w, size, st) {
    const out = [""];
    for (const word of text.split(" ")) { const t = out[out.length - 1]; if (t && I.measure(`${t} ${word}`, size, 400, st) > w) out.push(word); else out[out.length - 1] = t ? `${t} ${word}` : word; }
    return out;
  }
  function table(ops, C, x, y, w, rows, tall) {
    const z = tall ? 13 : 15, lab = Math.max(...rows.map(r => I.measure(r[0], z, 650))) + 24;
    for (const [k, v] of rows) {
      ops.push({ t: "path", d: `M${x},${y} H${x + w}`, stroke: C.hair, sw: 1 }, T(x, y + z * 1.4, k, z, C.ink, { weight: 650 }));
      for (const l of lines(v, w - lab, z)) { ops.push(T(x + lab, y + z * 1.4, l, z, C.ink)); y += z * 1.45; }
      y += z * 0.6;
    }
    return y;
  }
  function courses(ops, C, x, y, w, names, tall) {
    const z = tall ? 13 : 15, per = tall ? 1 : Math.min(names.length, 2), cw = w / per, lab = Math.max(...names.map(n => I.measure(n[0], z, 650))) + 16;
    names.forEach(([code, title], i) => {
      const cx = x + (i % per) * cw;
      ops.push(T(cx, y + z * 1.2, code, z, C.ink, { weight: 650 }), ...(title ? [T(cx + lab, y + z * 1.2, I.fit(title, cw - lab - 16, z), z, C.ink)] : []));
      if (i % per === per - 1 || i === names.length - 1) y += z * 1.6;
    });
    return y + 6;
  }

  // ── the dialog ───────────────────────────────────────────────────────────
  function open() {
    const V = App.V;
    O.off = O.off.filter(c => onCodes().includes(c));
    O.theme = O.theme || (SuiteTheme.isDark() ? "dark" : "light");
    const view = h("div", { class: "shot" }), bad = h("p", { class: "bad", role: "alert" }), size = h("span", { class: "why" }), opts = h("div", { class: "opts" });
    const pick = (label, key, list, value) => h("fieldset", {}, h("legend", { class: "why", text: label }), h("div", { class: "seg" }, list.map(([v, t]) =>
      h("label", {}, h("input", { type: "radio", class: "sr", name: "pic-" + key, value: v, checked: String(value ?? O[key]) === String(v), onchange: () => { O[key] = v; draw(key, v); } }), h("span", { text: t })))));
    const tick = (label, on, run) => check(label, h("input", { type: "checkbox", checked: on, onchange: e => { run(e.target.checked); paint(); } }));
    function draw(key, v) {
      const alt = V.classes.some(c => c.on && c.everyText) || outRuns().length;
      opts.replaceChildren(pick("What it shows", "scope", scopes()),
        O.scope === "all" ? "" : pick("Shape", "shape", [["wide", "Wide"], ["tall", "Tall, for a phone"]]),
        pick("Colours", "theme", [["light", "Light"], ["dark", "Dark"]]),
        h("fieldset", {}, h("legend", { class: "why", text: "Put in" }), h("div", { class: "ticks" }, tick("Rooms", O.rooms, x => { O.rooms = x; }),
          O.scope === "term" && alt ? tick("Dates of classes that don’t meet every week", O.table, x => { O.table = x; }) : null, tick("Course names", listed(O), x => { O.list = x; }))),
        onCodes().length > 1 ? h("fieldset", {}, h("legend", { class: "why", text: "Courses" }), h("div", { class: "ticks" }, onCodes().map(c => tick(c, !O.off.includes(c), x => { O.off = x ? O.off.filter(y => y !== c) : O.off.concat(c); })))) : "",
        pick("File", "format", [["png", "PNG"], ["svg", "SVG"]]), O.format === "png" ? pick("Size", "scale", [[2, "2×"], [3, "3×"], [4, "4×"], [6, "6×"]]) : "");
      if (key) { const el = opts.querySelector(`input[name="pic-${key}"][value="${v}"]`); if (el) el.focus(); }
      paint();
    }
    let turn = 0;
    async function paint() {
      const mine = ++turn;
      try {
        await document.fonts.ready;
        const sp = spec(O), cv = await I.toCanvas(sp, Math.min(1, 1100 / sp.width) * Math.min(2, devicePixelRatio || 1) * 0.75);
        if (mine !== turn) return;
        bad.textContent = "";
        cv.setAttribute("role", "img"); cv.setAttribute("aria-label", "The picture as it will be saved");
        view.className = "shot" + (sp.height > sp.width * 1.3 ? " up" : "");
        view.replaceChildren(cv);
        const k = I.fitScale(sp.width, sp.height, +O.scale);
        size.textContent = O.format === "svg" ? "" : `${Math.round(sp.width * k)} × ${Math.round(sp.height * k)} pixels${k < +O.scale ? ", the largest this browser can make" : ""}`;
      } catch (e) { if (mine === turn) { bad.textContent = e.message; view.replaceChildren(); size.textContent = ""; } }
    }
    const d = dialog({ title: "Save a picture", wide: true, body: h("div", { class: "pic" }, view, opts), first: "input",
      foot: [h("button", { class: "b go", type: "submit" }, "Save the picture"), size, bad],
      submit: () => { run(() => d.close(true), m => { bad.textContent = m; }); return false; } });
    draw();
  }
  async function run(done, fail) {
    try {
      const sp = spec(O), name = App.fileName("x").replace(/\.x$/, "") + (O.scope === "term" ? "-schedule" : O.scope === "week" ? `-week-${App.week + 1}` : "-all-weeks") + (O.shape === "tall" && O.scope !== "all" ? "-tall" : "");
      if (O.format === "svg") { await document.fonts.ready; download(name + ".svg", I.toSVG(sp), "image/svg+xml;charset=utf-8"); done(); say(`Saved ${name}.svg. It looks best where Roboto Serif is installed.`); return; }
      const r = await I.toPNG(sp, +O.scale);
      download(name + ".png", r.blob); done(); say(`Saved ${name}.png.`);
    } catch (e) { fail(e.message || String(e)); }
  }
  return { open, spec, options: O };
})();
