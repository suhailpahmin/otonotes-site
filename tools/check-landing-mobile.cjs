// With the local static server running: node tools/check-landing-mobile.cjs
// Requires playwright-core and its Chromium headless shell. Set PLAYWRIGHT_MODULE
// to use a preinstalled copy. EVIDENCE_DIR optionally writes screenshots and data.
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright-core');
const fs = require('node:fs/promises');
const path = require('node:path');
const url = process.env.LANDING_URL || 'http://127.0.0.1:8765/';
const out = process.env.EVIDENCE_DIR;

async function audit(browser, width, height, mobile) {
  const page = await browser.newPage({ viewport: { width, height }, isMobile: mobile, hasTouch: mobile });
  const failures = [];
  const check = (condition, message) => { if (!condition) failures.push(message); };
  page.on('pageerror', error => failures.push(error.message));
  page.on('console', message => { if (message.type() === 'error') failures.push(message.text()); });
  // Never submit to the real waitlist from this test.
  await page.route('**/rpc/join_waitlist', route => route.abort());
  await page.goto(url);
  const inspect = () => page.evaluate(() => {
    const box = el => el.getBoundingClientRect();
    const round = n => Math.round(n * 10) / 10;
    const header = box(document.querySelector('.site-header'));
    const controls = [...document.querySelectorAll('.site-header a, .site-header button')].filter(el => el.offsetWidth);
    return { language: document.documentElement.lang, viewport: innerWidth, pageWidth: document.documentElement.scrollWidth,
      controls: controls.map(el => { const r = box(el); return { label: el.textContent.trim(), left: round(r.left), right: round(r.right), width: round(r.width), height: round(r.height) }; }),
      headerBottom: header.bottom,
      meeting: (() => { const track = box(document.querySelector('.scene-03-track')); const sticky = box(document.querySelector('.scene-03-sticky')); return { track: track.height, stage: sticky.height, position: getComputedStyle(document.querySelector('.scene-03-sticky')).position }; })() };
  });
  const en = await inspect();
  if (out && width === 320) {
    await page.locator('.meeting-panel').evaluate(el => el.scrollIntoView({ block: 'start' }));
    await page.evaluate(() => scrollBy(0, -72));
    await page.screenshot({ path: path.join(out, '320-meeting.png') });
    await page.evaluate(() => scrollTo(0, 0));
  }
  const bm = page.locator('button[data-set=ms]');
  await (mobile ? bm.tap() : bm.click());
  const ms = await inspect();
  check(ms.language === 'ms', 'BM toggle should switch the page language');
  if (out && mobile && [320, 390].includes(width)) await page.screenshot({ path: path.join(out, `${width}-header-ms.png`) });
  for (const state of [en, ms]) {
    check(state.pageWidth <= width, `${state.language}: document is ${state.pageWidth}px wide`);
    for (const c of state.controls) check(c.left >= 0 && c.right <= width && c.width >= 44 && c.height >= 44, `${state.language}: ${c.label} out of bounds or undersized (${JSON.stringify(c)})`);
  }
  const go = page.locator('.nav-join');
  await (mobile ? go.tap() : go.click());
  const form = page.locator('#join');
  const email = form.locator('input[type=email]');
  check(new URL(page.url()).hash === '#join', 'header CTA should navigate to the waitlist');
  const anchor = await form.boundingBox();
  check(anchor.y >= ms.headerBottom - 1, `fixed header covers waitlist anchor (form y=${anchor.y}, header ends at ${ms.headerBottom})`);
  await email.fill('invalid');
  await form.locator('button').click();
  const invalid = await page.locator('#join').evaluate(el => !el.querySelector('input[type=email]').validity.valid && el.parentElement.querySelector('.form-msg').classList.contains('err'));
  check(invalid, 'invalid email should show the local validation error');
  const english = page.locator('button[data-set=en]');
  await (mobile ? english.tap() : english.click());
  check((await inspect()).language === 'en', 'EN toggle should restore English');

  const images = page.locator('.screen-img');
  const screens = [];
  for (let i = 0; i < await images.count(); i++) {
    const image = images.nth(i);
    await image.evaluate(el => { el.loading = 'eager'; });
    await image.evaluate(el => el.decode());
    await image.evaluate(el => el.closest('.phone-bezel, .phone-tile, .phone-outline').scrollIntoView({ block: 'center' }));
    // Wait for the scene reveal to finish before measuring/capturing the frame.
    await page.waitForTimeout(460);
    const m = await image.evaluate(el => {
      const frame = el.closest('.phone-screen, .tile-screen, .outline-screen');
      const r = el.getBoundingClientRect(), f = frame.getBoundingClientRect();
      const style = getComputedStyle(el), frameStyle = getComputedStyle(frame);
      const intrinsic = el.naturalWidth / el.naturalHeight;
      const crop = style.objectFit === 'cover' ? 1 - Math.min(intrinsic / (r.width / r.height), (r.width / r.height) / intrinsic) : 0;
      const excess = Math.max(f.left - r.left, r.right - f.right, f.top - r.top, r.bottom - f.bottom);
      return { scene: el.closest('section').id, image: el.getAttribute('src').split('/').pop(), fit: style.objectFit,
        intrinsic: [el.naturalWidth, el.naturalHeight], frame: [f.width, f.height], box: [r.width, r.height], cropPercent: +(crop * 100).toFixed(1), excess: +excess.toFixed(1), overflow: frameStyle.overflow, radius: frameStyle.borderRadius };
    });
    screens.push(m);
    check(m.cropPercent < 0.5 && m.excess <= 1 && m.overflow === 'hidden' && parseFloat(m.radius) > 0 && (m.fit === 'cover' || m.fit === 'contain' || Math.abs(m.box[0] / m.box[1] - m.intrinsic[0] / m.intrinsic[1]) < 0.003), `${m.scene} ${m.image}: ${m.cropPercent}% crop, ${m.excess}px outside aperture, fit=${m.fit}, overflow=${m.overflow}, radius=${m.radius}`);
    if (out && mobile && [320, 390].includes(width) && ['scene-02', 'scene-03', 'scene-04', 'scene-06', 'scene-07', 'scene-08'].includes(m.scene)) await page.screenshot({ path: path.join(out, `${width}-${m.scene}.png`) });
  }
  if (mobile) {
    check(en.meeting.position !== 'sticky' || en.meeting.stage <= height, `meeting pins a ${en.meeting.stage}px stage in a ${height}px viewport`);
    const order = await page.locator('.meeting-body').evaluate(el => {
      const bubbles = el.querySelector('.bubble-list'), minutes = el.querySelector('.minutes-card');
      return bubbles.getBoundingClientRect().bottom <= minutes.getBoundingClientRect().top && getComputedStyle(minutes).opacity === '1' && [...bubbles.children].every(b => getComputedStyle(b).opacity === '1');
    });
    check(order, 'meeting captions and minutes should both be visible in reading order');
  }
  if (out) await fs.writeFile(path.join(out, `${width}x${height}.json`), JSON.stringify({ en, ms, anchorY: anchor.y, screens, failures }, null, 2));
  console.log(`${width}×${height}: ${failures.length ? failures.join('\n  ') : `${screens.length} screenshots, navigation, header, waitlist validation and meeting layout passed`}`);
  await page.close();
  return failures.length;
}

(async () => {
  if (out) await fs.mkdir(out, { recursive: true });
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  try {
    let failures = 0;
    for (const args of [[320, 568, true], [375, 667, true], [390, 844, true], [430, 932, true], [667, 375, true], [1440, 900, false]]) failures += await audit(browser, ...args);
    process.exitCode = failures ? 1 : 0;
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
