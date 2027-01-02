"use strict";
/* End-to-end check in a real browser (needs Playwright: `npm i --no-save playwright`).
 * Serves the site locally, imports the fictional saved page as .html and as a real
 * Chrome "Single File" (.mhtml) snapshot, and asserts that the page never touches
 * the network beyond its own files. Run: npm run test:browser */
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const assert = require("node:assert/strict");
const { chromium } = require("playwright");
const { serve, ROOT, BASE_PATH } = require("./serve.js");

const SHOTS = path.join(ROOT, "test-results", "screenshots");
const sample = f => path.join(ROOT, "samples", f), fixture = f => path.join(__dirname, "fixtures", f);

(async () => {
  const { server, origin } = await serve();
  const base = origin + BASE_PATH;
  const opts = process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {};
  const browser = await chromium.launch(opts);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "otucal-"));
  fs.mkdirSync(SHOTS, { recursive: true });
  try {
    // A real "Webpage, Single File" save of the fictional page, made by Chrome itself.
    const src = await browser.newPage();
    await src.route("**/*", r => (r.request().url().startsWith(origin) ? r.continue() : r.abort()));
    await src.goto(`${base}samples/saved-schedule-page.example.html`);
    const cdp = await src.context().newCDPSession(src);
    const mhtml = path.join(tmp, "schedule.mhtml");
    fs.writeFileSync(mhtml, (await cdp.send("Page.captureSnapshot", { format: "mhtml" })).data);
    await src.close();

    const context = await browser.newContext({ viewport: { width: 1300, height: 860 }, colorScheme: "dark" });
    const errors = [], outside = [];
    const newPage = async () => {
      const page = await context.newPage();
      page.setDefaultTimeout(8000);
      page.on("pageerror", e => errors.push(e.message));
      page.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
      page.on("request", r => { if (!r.url().startsWith(base) && !r.url().startsWith("blob:")) outside.push(r.url()); });
      page.on("dialog", d => d.accept());
      await page.addInitScript(() => {
        window.__csp = [];
        document.addEventListener("securitypolicyviolation", e => window.__csp.push(`${e.violatedDirective} ${e.blockedURI}`));
      });
      await page.goto(base);
      return page;
    };
    const page = await newPage();
    const f = k => page.locator(`[data-f="${k}"]`);
    const state = () => page.evaluate(() => ({ count: App.V.count, open: App.V.open.map(q => q.title), term: App.V.term, codes: App.V.codes, week: App.week, view: App.view, lead: document.querySelector(".lead")?.textContent }));
    const slip = () => page.textContent(".slip");
    /** Import a file, replacing what's there. */
    const load = async file => {
      await page.setInputFiles("#fileInput", file);
      await page.waitForFunction(() => document.querySelector("dialog[open]") || App.view === "week" && App.D);
      if (await page.locator("dialog[open]").count()) await page.click("dialog[open] footer .b.go");
      await page.waitForSelector(".cols");
    };
    /** Settle every question the short way: nothing added, nothing turned off. */
    const settle = () => page.evaluate(() => { for (let q; (q = App.V.open[0]);) App.answer(q, q.id === "read" ? "none" : q.clash ? "both" : q.id.startsWith("hol:") ? "in" : "out"); });
    const downloading = async run => { const dl = page.waitForEvent("download"); await run(); const d = await dl; return { name: d.suggestedFilename(), data: fs.readFileSync(await d.path()) }; };

    // the page has its own look: light and dark switch, its own font, nothing from /design/
    assert.equal(await page.evaluate(() => getComputedStyle(document.body).backgroundColor), "rgb(11, 32, 49)", "follows the system");
    await page.evaluate(() => localStorage.setItem("design.settings", JSON.stringify({ stars: 40 })));
    await page.click(".sw");
    assert.equal(await page.getAttribute("html", "data-theme"), "light");
    assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem("design.settings"))), { stars: 40, theme: "light" }, "only the theme is written");
    assert.ok(await page.evaluate(async () => { await document.fonts.ready; return [...document.fonts].some(x => x.status === "loaded" && /Suite Serif/.test(x.family)); }), "its own font");
    console.log("ok light and dark, own font");

    for (const file of [sample("saved-schedule-page.example.html"), mhtml]) {
      await load(file);
      const st = await page.evaluate(() => ({ n: App.V.meetings.length, count: App.V.count, term: App.V.term, codes: App.V.codes, kinds: App.V.meetings.map(m => `${m.code} ${m.kind} ${m.days.join("")}`) }));
      assert.equal(st.term, "202609", file);
      assert.deepEqual(st.codes, ["DEMO 2100U", "DEMO 2200U"], file);
      assert.deepEqual([...st.kinds].sort(), ["DEMO 2100U Lecture 02", "DEMO 2100U Laboratory 1", "DEMO 2200U Lecture 13", "DEMO 2200U Tutorial 4"].sort(), file);
      assert.equal(st.count, 76, file);
      console.log(`ok ${path.extname(file)} import: ${st.n} meetings, ${st.count} events`);
    }

    // the week: moving about, leaving a day out, the raw file and the download
    assert.equal(await page.locator("#dl").count(), 0, "no Download while a question is open");
    const week = (await state()).week;
    await page.evaluate(() => document.activeElement.blur());
    await page.keyboard.press("ArrowRight");
    assert.equal((await state()).week, Math.min(week + 1, 13));
    await settle();
    await page.evaluate(() => App.setWeek(1));
    await f("day0").click();
    assert.equal((await state()).count, 75);
    assert.match(await slip(), /^Monday, \w+ \d+, left out, 1 class fewer\./);
    assert.equal(await page.locator(".day.out").count(), 1, "the day is hatched");
    assert.equal((await state()).lead, "75 classes, ready to download");
    await f("more").click();
    await page.getByRole("menuitem", { name: "See the raw file" }).click();
    assert.match(await page.textContent("dialog .raw"), /^BEGIN:VCALENDAR/);
    await page.keyboard.press("Escape");
    const file = await downloading(() => page.click("#dl"));
    assert.equal(file.name, "ontario-tech-202609.ics");
    assert.equal((file.data.toString().match(/BEGIN:VEVENT/g) || []).length, 75);
    await f("howGoogle").click();
    assert.match(await page.textContent("#into"), /Choose the \.ics file/, "how to import it opens once it's saved");
    await page.evaluate(() => document.activeElement.blur());
    await page.keyboard.press("Control+z");
    assert.equal((await state()).count, 76, "Ctrl Z puts the day back");
    console.log("ok the week, leaving a day out, Undo and the download");

    // the picture, with the fictional sample's alternating lab and a week left out
    await f("step0").click();
    await f("sample").click();
    await page.waitForSelector(".asks");
    await page.evaluate(() => App.setRead("2026-10-12"));
    await settle();
    await f("pic").click();
    await page.waitForSelector(".shot canvas");
    const choice = (name, value) => page.locator(`input[name="pic-${name}"][value="${value}"] + span`);
    const scopes = await page.locator('input[name="pic-scope"] + span').allTextContents();
    assert.equal(scopes[0], "Whole term");
    assert.match(scopes[1], /^Week \d+$/);
    assert.equal(scopes[2], "All 14 weeks");
    assert.equal(await page.locator("fieldset", { has: page.locator("legend", { hasText: /^Courses$/ }) }).locator("input").count(), 4, "a checkbox per course");
    assert.match(await page.textContent("dialog footer .why"), /^\d+ × \d+ pixels$/);
    // The dates under the sheet are the alternating lab's own; the lab is drawn once, dashed.
    const words = more => page.evaluate(m => Picture.spec({ ...Picture.options, ...m }).ops.filter(o => o.t === "text").map(o => (o.parts ? o.parts.map(p => p.text).join("") : o.text)), more);
    const lab = await page.evaluate(() => App.V.classes.find(c => c.every === 2).dates.filter(d => !App.V.out.has(d)).map(OProof.shortDay));
    const spec = await words({});
    for (const t of ["Fall 2026", "No classes", "Reading week, October 12 to 16", "Not an official Ontario Tech schedule; check yours for changes.", "Made by areeb, areeb-ece.github.io/otucalendar"]) assert.ok(spec.includes(t), `picture has "${t}"`);
    const dates = spec.find(t => t.startsWith(lab[0] + ", "));
    assert.ok(dates, "the lab's dates are listed");
    assert.equal(dates.split(", ").length, lab.length, "every one of them, without the week left out");
    assert.equal(spec.filter(t => /^every 2/.test(t)).length, 1, "the lab is one block, not one per date");
    assert.ok((await words({ shape: "tall" })).includes("Monday"), "the tall picture is a day list");
    const tall = await page.evaluate(() => { const s = Picture.spec({ ...Picture.options, shape: "tall" }); return s.height / s.width; });
    assert.ok(Math.abs(tall - 16 / 9) < 0.01, "tall is 9:16");
    const save = () => downloading(() => page.click("dialog footer .b.go"));
    const width = await page.evaluate(() => Picture.spec(Picture.options).width);
    const png = await save();
    assert.equal(png.name, "ontario-tech-202609-schedule.png");
    assert.equal(png.data.subarray(1, 4).toString(), "PNG");
    assert.equal(png.data.readUInt32BE(16), width * 3, "3× by default");
    await f("pic").click();
    await choice("scope", "all").click();
    await choice("format", "svg").click();
    assert.equal(await page.locator('input[name="pic-scale"]').count(), 0, "no size for an SVG");
    const svg = await save();
    assert.equal(svg.name, "ontario-tech-202609-all-weeks.svg");
    assert.match(svg.data.toString(), /^<svg xmlns="http:\/\/www.w3.org\/2000\/svg"[\s\S]*Week 14[\s\S]*Made by areeb[\s\S]*<\/svg>$/);
    await f("pic").click();
    await page.locator("fieldset", { has: page.locator("legend", { hasText: /^Courses$/ }) }).locator("input").first().click();
    await choice("format", "png").click();
    await choice("scope", "week").click();
    const one = await save();
    assert.match(one.name, /^ontario-tech-202609-week-\d+\.png$/);
    console.log(`ok picture: ${png.name} (${png.data.length} bytes), ${svg.name}, ${one.name}`);

    // Banner's current paste (subjects spelled out, a bi-weekly lab as one meeting per date):
    // every class lands in its own course, the two alternating labs give away reading week, and
    // confirming it leaves that week empty without making the weekly classes irregular.
    await f("step0").click();
    await f("paste").click();
    await page.fill("#pasteText", "");
    await page.click("dialog footer .b.go");
    assert.match(await page.textContent("#pasteBad"), /Paste the page first/);
    await page.fill("#pasteText", fs.readFileSync(sample("schedule-details-paste.example.txt"), "utf8"));
    await page.click("dialog footer .b.go");
    await page.waitForSelector(".asks");
    const p = await page.evaluate(() => ({ codes: [...App.V.codes].sort(), crns: [...new Set(App.V.meetings.map(m => m.crn))].sort(), every2: App.V.classes.filter(c => c.every === 2).length, count: App.V.count }));
    assert.deepEqual(p.codes, ["DEMO 1800U", "DEMO 2100U"]);
    assert.deepEqual(p.crns, ["70001", "70002", "70011", "70012"]);
    assert.equal(p.every2, 2, "both labs are joined into one class each, every 2 weeks");
    assert.match(await page.textContent(".asks>li"), /Which week is reading week\?Neither set of alternating classes meets that week\./);
    await f("a:read:2027-02-15").click();
    const after = await page.evaluate(() => ({ count: App.V.count, rw: App.D.answers.read, weekly: App.V.classes.filter(c => c.every === 1).length, ev: App.V.weeks[5].events.length, week: App.week }));
    assert.deepEqual(after, { count: p.count - 4, rw: "2027-02-15", weekly: 4, ev: 0, week: 5 }, "the four lectures listed in that week are gone, and it's the week on screen");
    assert.match(await slip(), /^Reading week left out, 4 classes fewer\./);
    await page.evaluate(() => App.setWeek(0));
    assert.ok(await page.locator(".k.alt").count() >= 1, "an alternating class has a dashed edge");
    assert.match(await page.textContent(".k.alt"), /every 2 weeks/, "and says so");
    // each course its colour; a lecture solid, every other type a tint of it
    const kinds = await page.evaluate(() => { const o = {}; for (let w = 0; w < 2; w++) { App.setWeek(w); document.querySelectorAll(".k").forEach(k => { o[k.getAttribute("aria-label").split(",")[0]] = [getComputedStyle(k).getPropertyValue("--c"), k.classList.contains("part")].join(); }); } return o; });
    assert.equal(new Set(Object.values(kinds)).size, 4, "a look per session");
    for (const [name, look] of Object.entries(kinds)) assert.equal(/true$/.test(look), !/Lecture/.test(name), name);
    await page.click(".list summary");
    assert.equal(await page.locator(".pan input").count(), 6, "a row per class");
    const pic = await words({ scope: "term", shape: "wide", off: [] });
    assert.ok(pic.includes("Reading week, February 15 to 19"), "the picture names the week left out");
    const labs = await page.evaluate(() => App.V.classes.filter(c => c.every === 2).map(c => c.dates.length));
    assert.equal(pic.filter(t => /^\w{3} \d+(, (\w{3} )?\d+){3,}$/.test(t)).length, labs.length, "each lab's own dates");
    assert.equal(pic.filter(t => /^DEMO \d+U Laboratory$/.test(t)).length, 4, "each lab is one block and one row, not one per date");
    console.log(`ok Banner paste: ${p.crns.length} sections, reading week confirmed, ${after.count} events`);

    assert.equal(await page.evaluate(() => localStorage.getItem("otu.schedule.v1")), null, "fictional DEMO schedules and the sample are never saved for GPA Tools");
    await settle();
    assert.equal(await page.locator("#gpa").count(), 0);

    // by hand, the last resort: a lecture and a lab of one course, then a second course
    await f("step0").click();
    await f("over").click();
    assert.equal((await state()).view, "add");
    await f("hand").click();
    const add = async (code, kind, days, start, end, every = "1", go = "Add, then another") => {
      await page.fill("#mCode", code); await page.fill("#mKind", kind);
      for (const d of days) await page.check(`dialog input[value=${d}]`);
      await page.fill("#mStart", start); await page.fill("#mEnd", end);
      await page.fill("#mFrom", "2027-01-11"); await page.fill("#mTo", "2027-04-09");
      await page.selectOption("#mEvery", every);
      await page.click(`dialog footer button:text-is("${go}")`);
    };
    await page.click('dialog footer button:text-is("Add class")');
    assert.match(await page.textContent("#mBad"), /code/, "an empty class is refused");
    await add("chem 1800u", "Lecture", ["Mon", "Wed"], "11:10", "12:30");
    await add("CHEM 1800U", "Laboratory", ["Fri"], "14:10", "17:00", "2");
    await add("PHY 1010U", "Lecture", ["Tue"], "09:40", "11:00", "1", "Add class");
    const hand = await page.evaluate(() => ({ codes: App.V.codes, term: App.V.term, looks: new Set(App.V.classes.map(c => c.color + c.m.kind)).size, lab: App.V.meetings.find(m => m.kind === "Laboratory").intervalWeeks, count: App.V.count }));
    assert.deepEqual(hand, { codes: ["CHEM 1800U", "PHY 1010U"], term: "202701", looks: 3, lab: 2, count: 13 * 2 + 7 + 13 });
    // the same classes with reading week January 18 to 22: the lab skips over it in its count
    await f("a:read:pick").click();
    await page.click('dialog .picks button:text-is("January 18 to 22")');
    const rw = await page.evaluate(() => ({ count: App.V.count, w2: App.V.weeks[1].events.length, lab: App.V.events.filter(e => /Laboratory/.test(e.summary)).map(e => OC.isoDay(e.day)).slice(0, 3), rw: App.D.answers.read }));
    assert.deepEqual(rw, { count: hand.count - 3 - 1, w2: 0, lab: ["2027-01-15", "2027-02-05", "2027-02-19"], rw: "2027-01-18" });
    await page.click("#ans summary");
    assert.match(await page.textContent("#ans"), /Reading week left out/);
    // adding one more adds to the schedule, and a class typed by hand can be changed or removed
    await page.locator('.list:not([open]) summary').click({ timeout: 1000 }).catch(() => {});
    await f("add").click();
    await add("BIOL 1010U", "Lecture", ["Thu"], "09:40", "11:00", "1", "Add class");
    assert.deepEqual((await state()).codes, ["CHEM 1800U", "PHY 1010U", "BIOL 1010U"]);
    await page.evaluate(() => App.setWeek(0));
    await page.locator(".k", { hasText: "BIOL 1010U" }).click();
    await page.click('dialog footer button:text-is("Remove it")');
    assert.deepEqual((await state()).codes, ["CHEM 1800U", "PHY 1010U"]);
    console.log(`ok by hand: ${hand.codes.length} courses, ${hand.count} events; reading week in week 2 → ${rw.count}`);

    // GPA Tools: the by-hand term was saved with only code, title, CRN and type; the box forgets it
    const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem("otu.schedule.v1")));
    const kept = await saved();
    assert.deepEqual(Object.keys(kept.terms), ["202701"]);
    assert.deepEqual(kept.terms["202701"].courses.map(c => c.code), ["CHEM 1800U", "PHY 1010U"]);
    assert.deepEqual(Object.keys(kept.terms["202701"].courses[0]).sort(), ["code", "crns", "kinds", "title"]);
    assert.deepEqual(kept.terms["202701"].courses[0].kinds, ["Lecture", "Laboratory"]);
    assert.equal(await page.getAttribute(".rail .gt", "href"), "/GPATools/");
    await settle();
    await page.uncheck("#gpa");
    assert.equal(await page.evaluate(() => localStorage.getItem("otu.schedule.v1")), null);
    assert.equal(await page.evaluate(() => localStorage.getItem("otucalendar.shareGpa")), "off");
    // a real saved page (the sample's DEMO codes renamed) saves its term, and "Start over" keeps it
    const real = path.join(tmp, "real-schedule.html");
    fs.writeFileSync(real, fs.readFileSync(sample("saved-schedule-page.example.html"), "utf8").replace(/DEMO/g, "TEST"));
    await load(real);
    assert.equal(await page.evaluate(() => localStorage.getItem("otu.schedule.v1")), null, "while off, nothing is saved");
    await settle();
    await page.check("#gpa");
    const again = await saved();
    assert.deepEqual(Object.keys(again.terms), ["202609"]);
    const tc = again.terms["202609"].courses;
    assert.ok(tc.length && tc.every(c => /^TEST \d{4}U$/.test(c.code) && c.title && c.crns.length && c.kinds.length));
    assert.ok(!/Example Teacher|Building|Room|20\d\d-\d\d-\d\d/i.test(JSON.stringify(again)), "no rooms, instructors or dates are saved");
    await f("step0").click();
    await f("over").click();
    assert.deepEqual(Object.keys((await saved()).terms), ["202609"], "Start over keeps the saved terms");
    await page.click(".slip button");
    assert.deepEqual((await state()).codes, ["TEST 2100U", "TEST 2200U"], "Start over can be undone");
    await f("step0").click();
    await f("over").click();
    await f("sample").click();
    assert.deepEqual(Object.keys((await saved()).terms), ["202609"], "the sample does not touch them");
    console.log("ok GPA Tools: saved, switched off, kept on start over, sample not saved");

    // every question of a full term, answered; each one named over Download
    await load(fixture("winter.json"));
    assert.equal(await page.textContent("#live"), "4 questions left");
    assert.equal(await page.locator(".asks>li").count(), 4);
    await f("a:read:2027-02-15").click();
    await page.click('[data-q="hol:2027-03-26"] button:text-is("Leave it out")');
    assert.equal((await state()).week, 10, "the sheet goes to the week of the answer");
    await page.click('.asks button:text-is("Leave it out")');
    await page.click('.asks button:text-is("Turn one off")');
    assert.equal(await page.locator(".menu .it").count(), 2, "the two classes that overlap");
    await page.keyboard.press("Escape");
    await page.click('.asks button:text-is("Keep both")');
    assert.equal((await state()).lead, "131 classes, ready to download");
    assert.equal(await page.evaluate(() => document.activeElement.className), "lead", "the keyboard goes on to the file");
    assert.equal((await page.textContent(".gone")).replace(/\u00a0/g, " "), "Without reading week, Good Friday and MATH 1850U, which has no time.");
    // days left out by typing them: shown back in words; one that can't be read holds the file
    await page.click("#ans summary");
    await page.fill("#another", "Mar 5, blah");
    assert.match(await page.textContent("#anotherRead"), /Friday, March 5, 1 class“blah” isn’t a date\./);
    await f("leave").click();
    assert.equal(await page.locator("#dl").count(), 0, "a line that can't be read holds the file back");
    await page.click('.asks button:text-is("Forget it")');
    assert.equal((await state()).count, 130);
    // the wording of each event, checked before it's used
    await page.selectOption("#says", "own");
    await page.fill("#tTitle", "{Nope}");
    await page.click("dialog footer .b.go");
    assert.match(await page.textContent("#wBad"), /Nope/);
    await page.fill("#tTitle", "{CourseCode} in {RoomNumber}");
    await page.click("dialog footer .b.go");
    assert.match(await page.evaluate(() => App.V.ics), /SUMMARY:MATH 1020U in 1101/);
    await page.selectOption("#rm", "10");
    assert.match(await page.evaluate(() => App.V.ics), /TRIGGER:-PT10M/);
    // a class: its details, its entry in the file, how often it repeats
    await page.evaluate(() => App.setWeek(0));
    await page.locator(".k", { hasText: "ENGR 1200U Tutorial" }).click();
    assert.match(await page.locator("dialog .raw").textContent(), /^BEGIN:VEVENT\nUID:[\s\S]*ENGR 1200U[\s\S]*END:VEVENT$/);
    const n = (await state()).count;
    await page.selectOption("#rep", "2");
    assert.ok((await state()).count < n, "every 2 weeks is fewer classes");
    console.log("ok questions, typed dates, event wording, reminder, repeats");

    // a second file asks; a picture isn't a schedule; the .json saved here comes back the same
    const copy = await downloading(async () => { await f("more").click(); await page.getByRole("menuitem", { name: "Save a copy (.json)" }).click(); });
    assert.equal(copy.name, "ontario-tech-202701.json");
    const json = path.join(tmp, copy.name); fs.writeFileSync(json, copy.data);
    await page.setInputFiles("#fileInput", json);
    await page.waitForSelector("dialog[open]");
    assert.match(await page.textContent("dialog[open]"), /already have a schedule open/);
    await page.click('dialog footer button:text-is("Add to it")');
    assert.equal(await page.evaluate(() => App.V.classes.length), await page.evaluate(() => new Set(App.V.classes.map(c => c.id)).size), "nothing twice");
    const wrong = path.join(tmp, "photo.png"); fs.writeFileSync(wrong, "x");
    await f("step0").click();
    await page.setInputFiles("#fileInput", wrong);
    await page.waitForSelector("#importError");
    assert.match(await page.textContent("#importError"), /photo\.png isn’t a saved page/);
    await f("back").click();

    // kept here only when asked; a kept copy that can't be read says so
    assert.equal(await page.evaluate(() => localStorage.getItem("otucalendar.schedule.v1")), null);
    await settle();
    await page.check("#keep");
    const before = await state();
    await page.reload();
    await page.waitForSelector(".cols");
    assert.equal((await state()).count, before.count, "the kept schedule is back, answers and all");
    assert.equal((await state()).open.length, 0);
    await page.uncheck("#keep");
    assert.equal(await page.evaluate(() => localStorage.getItem("otucalendar.schedule.v1")), null);
    await page.evaluate(() => localStorage.setItem("otucalendar.schedule.v1", "{oops"));
    await page.reload();
    assert.match(await page.textContent("#importError"), /can’t be read/);
    assert.equal(await page.evaluate(() => localStorage.getItem("otucalendar.schedule.v1")), "{oops", "and it's left where it is");
    await page.evaluate(() => localStorage.removeItem("otucalendar.schedule.v1"));
    console.log("ok a second file, .json round trip, wrong file, kept only when asked");

    // "areeb" goes to the portfolio; the phone layout still has the picture, one question at a time
    assert.equal(await page.getAttribute(".foot a", "href"), "https://areeb-ece.github.io/");
    assert.equal(await page.getAttribute(".foot a", "target"), null);
    for (const width of [390, 320]) {
      await page.setViewportSize({ width, height: 844 });
      for (const name of ["winter.json", "heavy.json"]) {
        await page.evaluate(() => { if (App.D) App.startOver(); }); // or its answers carry over
        await load(fixture(name));
        assert.equal(await page.locator(".asks>li:visible").count(), 1, "one question at a time");
        assert.equal(await page.locator("#days").count(), 1, "the day list");
        assert.match(await page.textContent("#bar"), /4 questions leftNext question/);
        await settle();
        assert.ok(await f("pic").isVisible());
        assert.equal(await page.textContent("#bar"), "Download file");
        const wide = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
        assert.ok(wide[0] <= wide[1] + 1, `phone: no sideways scroll (${wide})`);
      }
    }
    console.log("ok portfolio link, phone layout");

    // pictures of the main screens, kept by CI
    for (const [name, width] of [["desktop", 1440], ["phone", 390]]) {
      await page.setViewportSize({ width, height: 900 });
      await page.evaluate(() => App.startOver());
      await load(fixture("winter.json"));
      await page.screenshot({ path: path.join(SHOTS, `week-${name}.png`), fullPage: true });
    }

    assert.deepEqual(outside, [], "the page must not make network requests outside its own files");
    assert.deepEqual(await page.evaluate(() => window.__csp), [], "no Content Security Policy violations");
    assert.deepEqual(errors, []);
    console.log("ok no outside requests, no errors");
  } finally {
    await browser.close();
    server.close();
    fs.rmSync(tmp, { recursive: true, force: true });
  }
})().catch(e => { console.error(e); process.exitCode = 1; });
