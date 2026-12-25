/* eslint-disable no-console */
/**
 * QB-05 visual QA (design §11): screenshots and automatic checks of the REAL student attempt page
 * for every question in the dev fixture (blueai-backend/scripts/bank_fixture_assessment.py), at
 * desktop (1280x800) and phone (390x844) width, plus the PHY-0001 prototype for comparison.
 *
 * Needs: the backend on :8000 with the fixture loaded, the frontend build served on --base, and a
 * local Chrome (Playwright drives it through channel "chrome"; no browser download).
 *
 *   node scripts/bank-visual-qa.js --base http://localhost:3000 --api http://127.0.0.1:8000 \
 *     --attempt qb05-visual-qa-attempt --out <dir> --prototype ../question-bank-pack/prototype/q1_student_view.html
 *
 * The fullscreen API is removed in the test browser so the page's fullscreen lockout (which
 * auto-submits after 3 exits) never fires; everything else is the production page.
 * Writes <out>/<width>/<nn>-<question>.png, <out>/qa-results.json and <out>/qa-checklist.md.
 */
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const arg = (name, dflt) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : dflt;
};
const BASE = arg('base', 'http://localhost:3000');
const API = arg('api', 'http://127.0.0.1:8000');
const ATTEMPT = arg('attempt', 'qb05-visual-qa-attempt');
const OUT = path.resolve(arg('out', 'qb05-visual-qa'));
const PROTOTYPE = arg('prototype');
const LOCAL = /^(https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?\/|data:|blob:|file:)/;

const VIEWPORTS = [
  { name: 'desktop-1280x800', viewport: { width: 1280, height: 800 } },
  { name: 'phone-390x844', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
];
// Show the whole scrolling question column in one full-page screenshot.
const UNCLIP = '.h-screen{height:auto!important;min-height:100vh}.overflow-hidden{overflow:visible!important}.overflow-y-auto{overflow:visible!important}';

function expectedFor(q) {
  const figs = Object.fromEntries((q.figures || []).map((f) => [f.id, f]));
  const used = new Set(q.stemFigureIds || []);
  (q.parts || []).forEach((p) => (p.figureIds || []).forEach((id) => used.add(id)));
  const usedFigs = [...used].map((id) => figs[id]).filter(Boolean);
  const blocked = (q.parts || []).flatMap((p) => (p.responses || []).filter((r) => r.capability?.status !== 'supported'));
  // A part shows its own figures (a figure used by two parts is shown at both); stem figures once.
  const stemIds = q.stemFigureIds || [];
  const shown = [...stemIds, ...(q.parts || []).flatMap((p) => (p.figureIds || []).filter((id) => !stemIds.includes(id)))]
    .map((id) => figs[id]).filter(Boolean);
  return {
    bank: (q.parts || []).some((p) => Array.isArray(p.responses)),
    parts: (q.parts || []).length,
    images: shown.filter((f) => f.hasFile && f.kind !== 'table').length,
    tables: shown.filter((f) => f.kind === 'table').length,
    dataOnly: usedFigs.filter((f) => !f.hasFile && f.kind !== 'table').length,
    blocked: blocked.length,
    symbols: [...new Set(((q.questionBody || '') + (q.parts || []).map((p) => p.partPrompt).join(' ')).match(/[^\x00-\x7F]/g) || [])],
  };
}

async function newContext(browser, vp, log) {
  const ctx = await browser.newContext({ viewport: vp.viewport, isMobile: vp.isMobile, hasTouch: vp.hasTouch, deviceScaleFactor: vp.deviceScaleFactor || 1 });
  await ctx.addInitScript(() => {
    for (const k of ['requestFullscreen', 'webkitRequestFullscreen', 'mozRequestFullScreen', 'msRequestFullscreen']) {
      try { delete Element.prototype[k]; Object.defineProperty(Element.prototype, k, { value: undefined }); } catch (e) { /* ignore */ }
    }
  });
  ctx.on('request', (r) => { if (!LOCAL.test(r.url())) log.thirdParty.add(r.url()); });
  ctx.on('response', (r) => { if (r.status() >= 400) log.failed.add(`${r.status()} ${r.url()}`); });
  return ctx;
}

// The floating Calculator / Maths keyboard buttons can cover "Next" (a finding in its own right),
// so Next is activated from the keyboard, as a keyboard user would; whether a pointer click would
// have hit something else is recorded.
async function pressNext(page, log) {
  const next = page.getByRole('button', { name: 'Next' });
  const covered = await next.evaluate((el) => {
    // as a student would: scrolled to the end of the question
    const main = document.querySelector('[data-testid="attempt-main"]');
    if (main) main.scrollTop = main.scrollHeight;
    const r = el.getBoundingClientRect();
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return hit && !el.contains(hit) ? (hit.closest('button')?.title || hit.tagName) : null;
  });
  if (covered && log) log.nextCoveredBy = covered;
  await next.focus();
  await page.keyboard.press('Enter');
}

// The app's CSP forbids eval, which Playwright's waitForFunction polling needs, so poll with
// page.evaluate (not affected by the page's CSP).
async function pollUntil(page, fn, arg, timeoutMs = 15000) {
  const end = Date.now() + timeoutMs;
  while (Date.now() < end) {
    if (await page.evaluate(fn, arg).catch(() => false)) return true;
    await page.waitForTimeout(200);
  }
  return false;
}

async function waitForQuestion(page, n) {
  await page.getByRole('heading', { name: `Question ${n}`, exact: true }).waitFor({ timeout: 15000 });
  await page.waitForLoadState('networkidle').catch(() => {});
  await pollUntil(page, () => [...document.images].every((i) => i.complete));
}

async function measure(page) {
  return page.evaluate(() => {
    const main = document.querySelector('[data-testid="attempt-main"]') || document.body;
    const imgs = [...main.querySelectorAll('img')];
    return {
      images: imgs.length,
      brokenImages: imgs.filter((i) => !i.naturalWidth).map((i) => i.alt || i.src.slice(0, 40)),
      imagesWithoutAlt: imgs.filter((i) => !i.hasAttribute('alt')).length,
      tables: main.querySelectorAll('table').length,
      tableCaptions: main.querySelectorAll('table > caption').length,
      notes: main.querySelectorAll('[role="note"]').length,
      bankParts: main.querySelectorAll('section[aria-labelledby^="part-"]').length,
      replacementChars: (main.innerText.match(/�/g) || []).length,
      text: main.innerText,
      horizontalScroll: document.documentElement.scrollWidth > window.innerWidth + 1,
      scrollWidth: document.documentElement.scrollWidth,
      contentWidth: Math.round(main.getBoundingClientRect().width),
    };
  });
}

async function captureAttempt(browser, vp, questions, results) {
  const log = { thirdParty: new Set(), failed: new Set(), console: [] };
  const ctx = await newContext(browser, vp, log);
  const page = await ctx.newPage();
  page.on('console', (m) => { if (m.type() === 'error') log.console.push(m.text().slice(0, 200)); });
  page.on('pageerror', (e) => log.console.push(`pageerror: ${String(e).slice(0, 200)}`));
  await page.goto(`${BASE}/enhanced-attempt/${ATTEMPT}`);
  const dir = path.join(OUT, vp.name);
  fs.mkdirSync(dir, { recursive: true });
  for (let i = 0; i < questions.length; i += 1) {
    const q = questions[i];
    const n = q.questionNumber;
    await waitForQuestion(page, n);
    const e = expectedFor(q);
    // figures arrive as blobs after the question renders: wait for the expected number to load
    await pollUntil(page, (want) => {
      const imgs = [...(document.querySelector('[data-testid="attempt-main"]') || document.body).querySelectorAll('img')];
      return imgs.length >= want && imgs.every((i) => i.complete && i.naturalWidth > 0);
    }, e.images);
    const m = await measure(page);
    const qid = q.parts?.some((p) => p.responses) ? `bank-${String(n).padStart(2, '0')}` : `legacy-${n}`;
    const missingSymbols = e.symbols.filter((s) => !m.text.includes(s));
    const issues = [];
    if (e.bank && m.bankParts !== e.parts) issues.push(`parts shown ${m.bankParts} of ${e.parts}`);
    if (m.images !== e.images) issues.push(`images ${m.images}, expected ${e.images}`);
    if (m.brokenImages.length) issues.push(`broken images: ${m.brokenImages.join(', ')}`);
    if (m.imagesWithoutAlt) issues.push(`${m.imagesWithoutAlt} image(s) without an alt attribute`);
    if (m.tables !== e.tables) issues.push(`tables ${m.tables}, expected ${e.tables}`);
    if (m.tableCaptions !== m.tables) issues.push('table without caption');
    if (m.notes < e.blocked + e.dataOnly) issues.push(`notes ${m.notes}, expected at least ${e.blocked + e.dataOnly}`);
    if (m.replacementChars) issues.push(`${m.replacementChars} replacement character(s)`);
    if (missingSymbols.length) issues.push(`symbols not in rendered text: ${missingSymbols.join(' ')}`);
    if (m.horizontalScroll) issues.push(`horizontal page scroll (${m.scrollWidth}px)`);
    if (vp.viewport.width < 768 && m.contentWidth < vp.viewport.width - 8) issues.push(`question column only ${m.contentWidth}px wide`);
    const style = await page.addStyleTag({ content: UNCLIP });
    const file = path.join(dir, `${String(n).padStart(2, '0')}-${qid}.png`);
    await page.screenshot({ path: file, fullPage: true, timeout: 90000 })
      .catch(() => page.screenshot({ path: file, fullPage: true, timeout: 90000 }));  // long pages: one retry
    results.push({ viewport: vp.name, questionNumber: n, file: path.relative(OUT, file), expected: { ...e, symbols: e.symbols.join('') },
                   measured: { ...m, text: undefined }, issues });
    await style.evaluate((el) => el.remove());
    if (i + 1 < questions.length) await pressNext(page, log);
  }
  await ctx.close();
  return { thirdParty: [...log.thirdParty], failed: [...log.failed], console: [...new Set(log.console)].slice(0, 30),
           nextButtonCoveredBy: log.nextCoveredBy || null };
}

async function interactionChecks(browser, questions) {
  // Real keystrokes in the real page: bank fields (PHY-0001), MathLive and the Ω key (legacy question).
  const log = { thirdParty: new Set(), failed: new Set(), console: [] };
  const ctx = await newContext(browser, VIEWPORTS[0], log);
  const page = await ctx.newPage();
  const out = {};
  await page.goto(`${BASE}/enhanced-attempt/${ATTEMPT}`);
  await waitForQuestion(page, 1);
  // PHY-0001(a) name; (c) value + unit, keyboard only
  await page.getByLabel('Part (a) your answer').click();
  await page.keyboard.type('ammeter');
  await page.getByLabel('Answer', { exact: true }).first().focus();
  await page.keyboard.type('20.0');
  await page.keyboard.press('Tab');
  await page.keyboard.press('ArrowDown');
  out.unitFocused = await page.evaluate(() => document.activeElement?.value);
  await page.waitForTimeout(2500); // autosave debounce is 1.5 s

  // Legacy question: MathLive typing and the maths keyboard
  const legacy = questions[questions.length - 1].questionNumber;
  for (let k = 1; k < legacy; k += 1) await pressNext(page, log);
  await waitForQuestion(page, legacy);
  const partA = page.locator('.border-l-4').nth(0);
  await partA.getByRole('button', { name: 'Maths' }).click();
  const mf = partA.locator('math-field');
  await mf.click();
  await page.keyboard.type('I=6.0/4000');
  await page.getByRole('button', { name: /Maths Keyboard/ }).click();
  await page.getByRole('button', { name: 'Omega', exact: true }).click();
  out.mathliveLatex = await mf.evaluate((el) => el.getValue('latex'));
  const partB = page.locator('.border-l-4').nth(1);
  const ta = partB.locator('textarea');
  await ta.click();
  await page.keyboard.type('ohm, symbol ');
  const omegaUnit = page.getByRole('button', { name: 'Ohms (omega)' });
  await omegaUnit.focus();
  await page.keyboard.press('Enter');  // keyboard-only activation
  out.textModeValue = await ta.inputValue();
  await page.waitForTimeout(2500);
  const saved = await (await page.request.get(`${API}/api/public/enhanced-attempt/${ATTEMPT}`)).json();
  out.storedAnswers = saved.attempt.answers;

  // Reload: are the answers back?
  await page.reload();
  await waitForQuestion(page, 1);
  out.afterReload = {
    partA: await page.getByLabel('Part (a) your answer').inputValue(),
    value: await page.getByLabel('Answer', { exact: true }).first().inputValue(),
    unitChecked: await page.locator('input[type=radio]:checked').evaluateAll((els) => els.map((e) => e.value)),
  };
  out.failedRequests = [...log.failed];
  out.thirdParty = [...log.thirdParty];
  await ctx.close();
  return out;
}

async function capturePrototype(browser) {
  if (!PROTOTYPE) return null;
  const blocked = new Set();
  const out = {};
  for (const vp of VIEWPORTS) {
    const ctx = await browser.newContext({ viewport: vp.viewport, isMobile: vp.isMobile, deviceScaleFactor: vp.deviceScaleFactor || 1 });
    await ctx.route('**/*', (route) => {
      const u = route.request().url();
      if (u.startsWith('file:') || u.startsWith('data:')) return route.continue();
      blocked.add(u);
      return route.abort();
    });
    const page = await ctx.newPage();
    await page.goto(`file:///${path.resolve(PROTOTYPE).replace(/\\/g, '/')}`);
    await page.waitForTimeout(500);
    const file = path.join(OUT, vp.name, '00-prototype-PHY-0001.png');
    fs.mkdirSync(path.dirname(file), { recursive: true });
    await page.screenshot({ path: file, fullPage: true });
    out[vp.name] = path.relative(OUT, file);
    await ctx.close();
  }
  return { screenshots: out, blockedThirdPartyRequests: [...blocked] };
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const data = await (await fetch(`${API}/api/public/enhanced-attempt/${ATTEMPT}`)).json();
  const questions = data.assessment.questions;
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const results = [];
  const runs = {};
  for (const vp of VIEWPORTS) runs[vp.name] = await captureAttempt(browser, vp, questions, results);
  const interactions = await interactionChecks(browser, questions);
  const prototype = await capturePrototype(browser);
  await browser.close();
  const report = { base: BASE, attempt: ATTEMPT, questions: questions.length, runs, interactions, prototype, results };
  fs.writeFileSync(path.join(OUT, 'qa-results.json'), JSON.stringify(report, null, 1));
  const lines = ['# QB-05 visual QA checklist', '', `Questions: ${questions.length}. Viewports: ${VIEWPORTS.map((v) => v.name).join(', ')}.`, '',
    '| Viewport | Q | Parts | Images | Tables | Notes | Issues |', '|---|---|---|---|---|---|---|'];
  for (const r of results) {
    lines.push(`| ${r.viewport} | ${r.questionNumber} | ${r.measured.bankParts}/${r.expected.parts} | ${r.measured.images}/${r.expected.images} | ${r.measured.tables}/${r.expected.tables} | ${r.measured.notes} | ${r.issues.join('; ') || 'none'} |`);
  }
  fs.writeFileSync(path.join(OUT, 'qa-checklist.md'), `${lines.join('\n')}\n`);
  const withIssues = results.filter((r) => r.issues.length);
  console.log(`screenshots: ${results.length}; with issues: ${withIssues.length}`);
  for (const [k, v] of Object.entries(runs)) console.log(k, 'third-party:', v.thirdParty.length, 'failed:', v.failed.length, 'console errors:', v.console.length);
  console.log('interactions:', JSON.stringify(interactions, null, 1));
  console.log('prototype:', JSON.stringify(prototype));
})().catch((e) => { console.error(e); process.exit(1); });
