/* theme.js, version 1. The same file in prereqflow, otucalendar and GPATools.
 * Runs in <head>, before the page draws, so there is no flash: sets data-theme on <html> to
 * the visitor's saved "light" or "dark". With no saved choice the attribute stays off and
 * css/suite.css follows the system, live.
 *
 * The choice is the `theme` field of localStorage `design.settings`, an entry every site at
 * areeb-ece.github.io shares. Only that field is ever written, and only when the visitor
 * presses the switch: the other fields belong to sites that still use them. Themes from the
 * old shared design count as light or dark by their colour scheme. */
(function () {
  "use strict";
  var KEY = "design.settings";
  var LIGHT = ["light", "ink", "sepia", "solar-light", "rose"]; // every other old theme was dark
  var OLD = ["prereqflow.theme", "otucalendar.theme", "gpatools.theme"]; // from before the sites shared one
  var root = document.documentElement;
  var system = window.matchMedia ? matchMedia("(prefers-color-scheme: dark)") : null;
  var subs = [];

  function entry() {
    try { var s = JSON.parse(localStorage.getItem(KEY)); return s && typeof s === "object" && !Array.isArray(s) ? s : null; } catch (e) { return null; }
  }
  // "light", "dark", or "" to follow the system
  function saved() {
    var s = entry(), t = s && s.theme;
    if (!s) try { for (var i = 0; i < OLD.length && !t; i++) t = localStorage.getItem(OLD[i]); } catch (e) {}
    if (typeof t !== "string" || t === "" || t === "auto") return "";
    return LIGHT.indexOf(t) >= 0 ? "light" : "dark";
  }
  function apply() {
    var t = saved();
    if (t) root.setAttribute("data-theme", t); else root.removeAttribute("data-theme");
    for (var i = 0; i < subs.length; i++) subs[i](isDark());
  }
  function isDark() {
    var t = root.getAttribute("data-theme");
    return t ? t === "dark" : !!(system && system.matches);
  }
  function choose(dark) {
    var s = entry() || {};
    s.theme = dark ? "dark" : "light";
    try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) { /* kept for this page only */ }
    root.setAttribute("data-theme", s.theme);
    for (var i = 0; i < subs.length; i++) subs[i](dark);
  }
  apply();
  if (system && system.addEventListener) system.addEventListener("change", apply);
  window.addEventListener("storage", function (e) { if (e.key === KEY || e.key === null) apply(); });
  window.SuiteTheme = { isDark: isDark, choose: choose, onChange: function (f) { subs.push(f); } };
})();
