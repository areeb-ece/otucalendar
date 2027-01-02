/* suite-ui.js, version 1. The same file in prereqflow, otucalendar and GPATools: change one,
 * copy it to the other two. What the three pages share on screen: the light/dark switch, the
 * undo slip, menus, dialogs, and how a grade is drawn. Styles are in css/suite.css.
 * (js/suite.js is the other shared file: the saved data the tools pass to each other.)
 *
 * The security policy forbids inline styles, so positions are set with style.setProperty,
 * and typed text only ever goes in through textContent. */
const SuiteUI = (function () {
  "use strict";
  const $ = (s, r = document) => r.querySelector(s);

  // ── building DOM ──────────────────────────────────────────────────────────
  // h("p", { class, text, vars: { "--x": "1px" }, onclick, ... }, ...children)
  function h(tag, props = {}, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (v === null || v === undefined || v === false) continue;
      if (k === "class") el.className = v;
      else if (k === "text") el.textContent = v;
      else if (k === "vars") for (const [n, x] of Object.entries(v)) el.style.setProperty(n, x);
      else if (k.startsWith("on") && typeof v === "function") el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? "" : v);
    }
    for (const kid of kids.flat(Infinity)) if (kid !== null && kid !== undefined && kid !== false) el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
    return el;
  }
  const NS = "http://www.w3.org/2000/svg";
  function s(tag, attrs = {}, ...kids) {
    const el = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) if (v !== null && v !== undefined && v !== false) el.setAttribute(k, v);
    for (const kid of kids.flat(Infinity)) if (kid) el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
    return el;
  }
  // the typeface has no arrows, ticks or chevrons: they're drawn
  const ICONS = {
    down: ["0 0 12 8", "M1 1l5 5 5-5", 12], left: ["0 0 12 14", "M9 1L3 7l6 6", 12], right: ["0 0 12 14", "M3 1l6 6-6 6", 12],
    tick: ["0 0 18 14", "M1.5 7.5l5 5L16.5 1.5", 18], x: ["0 0 14 14", "M1 1l12 12M13 1L1 13", 14],
  };
  function icon(name) {
    const [box, d, w] = ICONS[name], [, , bw, bh] = box.split(" ");
    return s("svg", { class: "ic", viewBox: box, width: w, height: (w * bh) / bw, "aria-hidden": "true" }, s("path", { d }));
  }

  // ── letters ───────────────────────────────────────────────────────────────
  const showLetter = (l) => String(l).replace("-", "−"); // stored data keeps the hyphen
  const sayLetter = (l) => String(l).replace("+", " plus").replace("-", " minus");
  // A final grade is a solid block; a grade so far is dashed and italic. words: write "so far"
  // beside it, where no key or column heading says it. What isn't written is still spoken.
  function grade(letter, final, words) {
    return h("span", { class: "g" + (final ? (letter === "F" ? " fail" : "") : " sofar") },
      h("b", { "aria-hidden": "true", text: showLetter(letter) }),
      h("span", { class: "sr", text: sayLetter(letter) + (final ? ", final" : words ? "" : " so far") }),
      !final && words ? "so far" : null);
  }

  // ── light and dark ────────────────────────────────────────────────────────
  function initSwitch() {
    const sw = $(".sw");
    if (!sw || !window.SuiteTheme) return;
    const paint = () => sw.setAttribute("aria-checked", String(SuiteTheme.isDark()));
    sw.addEventListener("click", () => SuiteTheme.choose(!SuiteTheme.isDark()));
    SuiteTheme.onChange(paint);
    paint();
  }

  // ── undo ──────────────────────────────────────────────────────────────────
  // Every change to saved work calls undo(text, back). The slip stays until the next change
  // replaces it or the student leaves the page; Ctrl Z goes back up to 20 changes.
  const past = [];
  let slipEl = null;
  function slipBox() {
    if (!slipEl) {
      slipEl = h("div", { class: "slip", role: "status", hidden: true });
      document.body.append(slipEl);
    }
    return slipEl;
  }
  function show(text, withUndo) {
    const el = slipBox();
    el.className = "slip" + (withUndo ? "" : " plain");
    el.replaceChildren(h("span", { text }), ...(withUndo ? [h("button", { type: "button", class: "b", onclick: () => undoLast(true) }, "Undo")] : []));
    el.hidden = false;
  }
  function undo(text, back) {
    past.push({ text, back });
    if (past.length > 20) past.shift();
    show(text, true);
  }
  const say = (text) => show(text, false);
  const hideSlip = () => { if (slipEl) slipEl.hidden = true; };
  function undoLast(fromSlip) {
    const last = past.pop();
    if (!last) return false;
    hideSlip();
    last.back();
    // the button that was pressed is gone: put focus somewhere the keyboard can go on from
    if (fromSlip && (!document.activeElement || document.activeElement === document.body)) { const m = $("main"); if (m) m.focus({ preventScroll: true }); }
    return true;
  }
  const clearUndo = () => { past.length = 0; hideSlip(); };
  const typing = (t) => !!t && (t.isContentEditable || /^(TEXTAREA|SELECT)$/.test(t.tagName) || (t.tagName === "INPUT" && !/^(checkbox|radio|button|range|file)$/.test(t.type)));
  addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === "z" && !typing(e.target) && !$("dialog[open]")) {
      if (undoLast(false)) e.preventDefault();
    }
  });

  // ── menus ─────────────────────────────────────────────────────────────────
  // items: [{ label, value, run, checked, href } | null (a rule)]. Arrows move, Escape closes
  // and gives focus back to the button.
  let openMenu = null;
  function closeMenu(refocus) {
    if (!openMenu) return;
    const m = openMenu;
    openMenu = null;
    m.el.remove();
    m.btn.setAttribute("aria-expanded", "false");
    if (refocus) m.btn.focus();
  }
  function menu(btn, items, opts = {}) {
    if (openMenu && openMenu.btn === btn) { closeMenu(true); return null; }
    closeMenu();
    const radio = items.some((i) => i && i.checked !== undefined);
    const el = h("div", { class: "menu", role: "menu", "aria-label": opts.label || btn.textContent.trim() }, items.map((i) => !i ? h("hr", { role: "separator" })
      : h(i.href ? "a" : "button", { class: "it", href: i.href, type: i.href ? null : "button", role: i.checked !== undefined ? "menuitemradio" : "menuitem", "aria-checked": i.checked !== undefined ? String(!!i.checked) : null, tabindex: "-1",
        onclick: () => { closeMenu(true); if (i.run) i.run(); } }, h("span", { text: i.label }), i.value !== undefined && i.value !== null ? h("span", { class: "v", text: i.value }) : radio && i.checked ? icon("tick") : null)));
    document.body.append(el);
    const r = btn.getBoundingClientRect(), w = el.offsetWidth, ht = el.offsetHeight, vw = document.documentElement.clientWidth;
    const left = Math.max(8, Math.min(opts.start || r.left + w <= vw - 8 ? r.left : r.right - w, vw - w - 8));
    const below = r.bottom + 4 + ht <= innerHeight || r.top - 4 - ht < 0;
    el.style.setProperty("left", left + scrollX + "px");
    el.style.setProperty("top", (below ? r.bottom + 4 : r.top - 4 - ht) + scrollY + "px");
    btn.setAttribute("aria-expanded", "true");
    openMenu = { el, btn };
    const its = [...el.querySelectorAll(".it")];
    el.addEventListener("keydown", (e) => {
      const i = its.indexOf(document.activeElement);
      const go = { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: its.length - 1 }[e.key];
      if (go !== undefined) { e.preventDefault(); its[(go + its.length) % its.length].focus(); }
      else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); closeMenu(true); }
      else if (e.key === "Tab") closeMenu(true);
      else if (e.key.length === 1 && /\S/.test(e.key)) { const n = [...its.slice(i + 1), ...its].find((x) => x.textContent.trim().toLowerCase().startsWith(e.key.toLowerCase())); if (n) n.focus(); }
    });
    (its.find((x) => x.getAttribute("aria-checked") === "true") || its[0]).focus();
    return el;
  }
  addEventListener("pointerdown", (e) => { if (openMenu && !openMenu.el.contains(e.target) && !openMenu.btn.contains(e.target)) closeMenu(); });
  addEventListener("resize", () => closeMenu());

  // ── dialogs ───────────────────────────────────────────────────────────────
  // For entering things only. body and foot are nodes; submit(form) returns false to stay open.
  // Focus goes to the first field and back to whatever opened it. With a key, what was typed is
  // kept when the dialog is closed without saving and opened again in the same visit.
  const drafts = new Map();
  function dialog({ title, body, foot, wide, submit, key, onclose, first }) {
    const opener = document.activeElement, openerId = opener && opener.id;
    let over = false;
    // finished at once, not on the browser's later "close" event, so what runs next can move focus
    const close = (done) => { if (over) return; over = true; finish(!!done); };
    const head = h("header", {}, h("h2", { id: "dlgTitle", text: title }), h("button", { type: "button", class: "x", "aria-label": "Close", onclick: () => close(false) }, icon("x")));
    const inner = h("div", { class: "in" }, body);
    const footer = foot ? h("footer", {}, foot) : null;
    const d = h("dialog", { class: "dlg" + (wide ? " wide" : ""), "aria-labelledby": "dlgTitle" }, head,
      submit ? h("form", { novalidate: true, onsubmit: (e) => { e.preventDefault(); const then = submit(e.target); if (then === false) return; close(true); if (typeof then === "function") then(); } }, inner, footer) : h("div", { class: "dbody" }, inner, footer));
    const fields = () => [...d.querySelectorAll("input[id]:not([type=file]),select[id],textarea[id]")];
    const finish = (kept) => {
      if (key) { if (kept) drafts.delete(key); else drafts.set(key, fields().map((f) => [f.id, /^(checkbox|radio)$/.test(f.type) ? f.checked : f.value])); }
      d.close();
      d.remove();
      const back = opener && document.contains(opener) ? opener : openerId ? document.getElementById(openerId) : null;
      if (back) back.focus({ preventScroll: true });
      if (onclose) onclose(kept);
    };
    d.addEventListener("close", () => close(false));
    d.addEventListener("pointerdown", (e) => { if (e.target === d) { const r = d.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) close(false); } });
    document.body.append(d);
    d.showModal();
    if (key && drafts.has(key)) for (const [id, v] of drafts.get(key)) {
      const f = fields().find((x) => x.id === id);
      if (!f) continue;
      if (typeof v === "boolean") { if (f.checked !== v) { f.checked = v; f.dispatchEvent(new Event("change", { bubbles: true })); } }
      else if (f.value !== v) { f.value = v; f.dispatchEvent(new Event(f.tagName === "SELECT" ? "change" : "input", { bubbles: true })); }
    }
    const f = first ? $(first, d) : $(".in input:not([type=hidden]),.in select,.in textarea,.in button", d);
    if (f) f.focus();
    return { el: d, close };
  }
  const field = (label, control, hint) => h("label", { class: "lab" }, h("span", { text: label }), control, hint ? h("span", { class: "why", text: hint }) : null);
  const check = (label, input) => h("label", { class: "chk" }, input, h("span", {}, label));

  function download(name, data, type) {
    const a = h("a", { href: URL.createObjectURL(data instanceof Blob ? data : new Blob([data], { type })), download: name });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }

  initSwitch();
  return { $, h, s, icon, showLetter, sayLetter, grade, undo, undoLast, clearUndo, say, hideSlip, typing, menu, closeMenu, dialog, field, check, download };
})();
