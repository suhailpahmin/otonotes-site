// With the local static server running: node tools/check-landing-mobile.cjs
// Requires playwright-core and its Chromium headless shell. Set PLAYWRIGHT_MODULE
// to use a preinstalled copy. EVIDENCE_DIR optionally writes screenshots and data.
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright-core');
const fs = require('node:fs/promises');
const path = require('node:path');
const url = process.env.LANDING_URL || 'http://127.0.0.1:8765/';
const out = process.env.EVIDENCE_DIR;
const APP_STORE_URL = 'https://apps.apple.com/app/id6845540757';

async function audit(browser, width, height, mobile) {
  const page = await browser.newPage({ viewport: { width, height }, isMobile: mobile, hasTouch: mobile });
  const failures = [];
  const check = (condition, message) => { if (!condition) failures.push(message); };
  page.on('pageerror', error => failures.push(error.message));
  page.on('console', message => { if (message.type() === 'error') failures.push(message.text()); });
  await page.goto(url, { waitUntil: 'networkidle' });

  const inspect = () => page.evaluate((storeUrl) => {
    const box = el => el.getBoundingClientRect();
    const round = n => Math.round(n * 10) / 10;
    const header = box(document.querySelector('.site-header'));
    const controls = [...document.querySelectorAll('.site-header a, .site-header button')].filter(el => el.offsetWidth);
    const phoneFrames = document.querySelectorAll('.phone-bezel').length;
    const storeLinks = [...document.querySelectorAll(`a[href="${storeUrl}"]`)].length;
    const comingSoonPills = document.querySelectorAll('.cta-coming-soon').length;
    const badges = [...document.querySelectorAll(`a.appstore-badge[href="${storeUrl}"] img`)].map(img => {
      const r = img.getBoundingClientRect();
      return { src: img.getAttribute('src'), width: round(r.width), height: round(r.height), loaded: img.complete && img.naturalWidth > 0 };
    });
    const bannerMeta = document.querySelector('meta[name="apple-itunes-app"]')?.content || '';
    const downloadUrlInJsonLd = [...document.querySelectorAll('script[type="application/ld+json"]')].some(el => el.textContent.includes('downloadUrl'));
    const waitlistForms = document.querySelectorAll('form[data-waitlist]').length;
    const bodyText = document.body.innerText || '';
    const hasEmDash = bodyText.includes('\u2014') || bodyText.includes('\u2013');
    const bodyFont = getComputedStyle(document.body).fontFamily;
    return {
      language: document.documentElement.lang,
      viewport: innerWidth,
      pageWidth: document.documentElement.scrollWidth,
      phoneFrames,
      storeLinks,
      comingSoonPills,
      badges,
      bannerMeta,
      downloadUrlInJsonLd,
      waitlistForms,
      hasEmDash,
      bodyText,
      bodyFont,
      controls: controls.map(el => {
        const r = box(el);
        return { label: el.textContent.trim(), left: round(r.left), right: round(r.right), width: round(r.width), height: round(r.height) };
      }),
      headerBottom: header.bottom
    };
  }, APP_STORE_URL);

  const en = await inspect();
  check(en.phoneFrames <= 1, `expected at most 1 phone frame, found ${en.phoneFrames}`);
  // Pre-order phase. On release day swap the badge for Apple's download badge and the "Pre-order" labels for "Download".
  check(en.storeLinks >= 3, `expected at least 3 App Store pre-order links (header, hero, closing), found ${en.storeLinks}`);
  check(en.comingSoonPills === 0, `expected 0 Coming Soon pills during pre-order, found ${en.comingSoonPills}`);
  check(en.badges.length === 2, `expected 2 official pre-order badges (hero, closing), found ${en.badges.length}`);
  for (const b of en.badges) {
    check(b.loaded && b.src.endsWith('pre-order-on-the-app-store-en.svg'), `badge artwork should be Apple's pre-order file and load, got ${JSON.stringify(b)}`);
    check(b.height >= 40, `badge must be at least 40px high on screen, got ${b.height}`);
  }
  check(en.bannerMeta === 'app-id=6845540757', `Smart App Banner meta should be active, got "${en.bannerMeta}"`);
  check(!en.downloadUrlInJsonLd, 'JSON-LD downloadUrl must stay commented until release');
  check(en.waitlistForms === 0, `expected 0 waitlist forms post-launch, found ${en.waitlistForms}`);
  check(!en.hasEmDash, 'rendered page text should contain zero em-dashes or en-dashes');
  check(!/coming soon/i.test(en.bodyText), 'EN page text should not say "Coming soon" during pre-order');
  check(en.bodyText.includes('Expected 25 January 2027'), 'EN page should show the expected date');
  check(en.bodyFont.includes('Manrope'), `expected Manrope font, got ${en.bodyFont}`);

  if (out && [390, 1440].includes(width)) {
    await page.screenshot({ path: path.join(out, `${width}-01-hero.png`) });
  }

  // Test Hero mode toggle (Private -> Accurate -> Private)
  const accurateBtn = page.locator('[data-hero-mode="accurate"]');
  await (mobile ? accurateBtn.tap() : accurateBtn.click());
  const heroModeAfter = await page.locator('#hero-3d-stage').getAttribute('data-mode');
  check(heroModeAfter === 'accurate', `hero mode should switch to accurate, got ${heroModeAfter}`);
  const privateBtn = page.locator('[data-hero-mode="private"]');
  await (mobile ? privateBtn.tap() : privateBtn.click());

  // Test interactive Summary Template switcher
  const clientTab = page.locator('.tpl-chip[data-tpl="sales"]');
  await clientTab.scrollIntoViewIfNeeded();
  await (mobile ? clientTab.tap() : clientTab.click());
  await page.waitForFunction(() => document.querySelector('#tpl-card-title').textContent.includes('Sales'), null, { timeout: 5000 }).catch(() => {});
  const tplTitle = await page.locator('#tpl-card-title').textContent();
  check(tplTitle.includes('Sales'), `template switcher failed, title=${tplTitle}`);

  // Test interactive Ask Oto prompt pills
  const launchAsk = page.locator('[data-ask="launch"]');
  await launchAsk.scrollIntoViewIfNeeded();
  const askSwitched = () => page.waitForFunction(() => document.querySelector('#ask-q-text').textContent.toLowerCase().includes('launch'), null, { timeout: 2000 }).then(() => true, () => false);
  await (mobile ? launchAsk.tap() : launchAsk.click());
  if (!(await askSwitched())) {
    // The first tap can land while the section is still scrolling or revealing; retry once.
    await launchAsk.scrollIntoViewIfNeeded();
    await (mobile ? launchAsk.tap() : launchAsk.click());
    await askSwitched();
  }
  const askQ = await page.locator('#ask-q-text').textContent();
  check(askQ.toLowerCase().includes('launch'), `Ask Oto prompt switch failed, q=${askQ}`);

  // Test BM language switch
  await page.evaluate(() => scrollTo(0, 0));
  const bm = page.locator('button[data-set=ms]');
  await (mobile ? bm.tap() : bm.click());
  await page.waitForFunction(() => document.documentElement.lang === 'ms' && document.querySelector('#tpl-card-title').textContent.includes('Jualan'), null, { timeout: 5000 }).catch(() => {});
  const ms = await inspect();
  check(ms.language === 'ms', 'BM toggle should switch the page language');
  check(!ms.hasEmDash, 'BM rendered text should contain zero em-dashes or en-dashes');
  check(!/akan datang/i.test(ms.bodyText), 'BM page text should not say "Akan datang" during pre-order');
  check(ms.bodyText.includes('Dijangka 25 Januari 2027') && ms.bodyText.includes('Prapesan'), 'BM page should show Dijangka date and Prapesan');
  const msTplTitle = await page.locator('#tpl-card-title').textContent();
  check(msTplTitle.includes('Jualan'), `BM toggle should localize active template card, got ${msTplTitle}`);

  for (const state of [en, ms]) {
    check(state.pageWidth <= width, `${state.language}: document is ${state.pageWidth}px wide (viewport ${width}px)`);
    for (const c of state.controls) {
      check(c.left >= 0 && c.right <= width && c.width >= 44 && c.height >= 44, `${state.language}: ${c.label} out of bounds or undersized (${JSON.stringify(c)})`);
    }
  }

  // Restore EN
  await page.evaluate(() => scrollTo(0, 0));
  const english = page.locator('button[data-set=en]');
  await (mobile ? english.tap() : english.click());
  check((await inspect()).language === 'en', 'EN toggle should restore English');

  // Test single real-app preview tabs & verify every screenshot aperture has 0% crop and no overflow
  const tabs = page.locator('.preview-tab');
  const screens = [];
  for (let i = 0; i < await tabs.count(); i++) {
    const tab = tabs.nth(i);
    const screenName = await tab.getAttribute('data-screen');
    await tab.scrollIntoViewIfNeeded();
    await (mobile ? tab.tap() : tab.click());
    await page.waitForTimeout(320);
    const image = page.locator(`[data-screen-panel="${screenName}"] .screen-img`);
    await image.evaluate(el => { el.loading = 'eager'; });
    await image.evaluate(el => el.decode());
    const m = await image.evaluate(el => {
      const frame = el.closest('.phone-screen');
      const r = el.getBoundingClientRect(), f = frame.getBoundingClientRect();
      const style = getComputedStyle(el), frameStyle = getComputedStyle(frame);
      const intrinsic = el.naturalWidth / el.naturalHeight;
      const crop = style.objectFit === 'cover' ? 1 - Math.min(intrinsic / (r.width / r.height), (r.width / r.height) / intrinsic) : 0;
      const excess = Math.max(f.left - r.left, r.right - f.right, f.top - r.top, r.bottom - f.bottom);
      return {
        image: el.getAttribute('src').split('/').pop(),
        fit: style.objectFit,
        intrinsic: [el.naturalWidth, el.naturalHeight],
        frame: [Math.round(f.width * 10) / 10, Math.round(f.height * 10) / 10],
        box: [Math.round(r.width * 10) / 10, Math.round(r.height * 10) / 10],
        cropPercent: +(crop * 100).toFixed(1),
        excess: +excess.toFixed(1),
        overflow: frameStyle.overflow,
        radius: frameStyle.borderRadius
      };
    });
    screens.push(m);
    check(
      m.cropPercent < 0.5 && m.excess <= 1 && m.overflow === 'hidden' && parseFloat(m.radius) > 0 && m.fit === 'contain',
      `${m.image}: ${m.cropPercent}% crop, ${m.excess}px outside aperture, fit=${m.fit}, overflow=${m.overflow}, radius=${m.radius}`
    );
  }

  // Mobile meeting flow reading order check
  if (mobile) {
    await page.locator('.meeting-panel').scrollIntoViewIfNeeded();
    await page.waitForTimeout(260);
    const order = await page.locator('.meeting-body').evaluate(el => {
      const bubbles = el.querySelector('.bubble-list'), minutes = el.querySelector('.minutes-card');
      return bubbles.getBoundingClientRect().bottom <= minutes.getBoundingClientRect().top + 1
        && getComputedStyle(minutes).opacity === '1'
        && [...bubbles.children].every(b => getComputedStyle(b).opacity === '1');
    });
    check(order, 'meeting captions and minutes should both be visible in reading order on mobile');
  }

  if (out && [390, 1440].includes(width)) {
    const sections = [
      ['02-bento', '#features'],
      ['03-live-demo', '#live-demo'],
      ['04-ask-oto', '#feature-ask-oto'],
      ['05-otto-room', '#feature-otto-room'],
      ['06-native-ios', '#feature-native-ios'],
      ['07-app-preview', '#app-preview'],
      ['08-plans', '#plans'],
      ['09-download', '#download']
    ];
    for (const [slug, sel] of sections) {
      await page.locator(sel).scrollIntoViewIfNeeded();
      await page.waitForTimeout(550);
      await page.screenshot({ path: path.join(out, `${width}-${slug}.png`) });
    }
  }

  if (out) {
    await fs.writeFile(path.join(out, `${width}x${height}.json`), JSON.stringify({ en, ms, screens, failures }, null, 2));
  }
  console.log(`${width}x${height}: ${failures.length ? failures.join('\n  ') : `${screens.length} app screens, App Store CTAs, Manrope, 0 em-dashes, demos, i18n & mobile layout passed`}`);
  await page.close();
  return failures.length;
}

(async () => {
  if (out) await fs.mkdir(out, { recursive: true });
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  try {
    let failures = 0;
    for (const args of [[320, 568, true], [375, 667, true], [390, 844, true], [430, 932, true], [667, 375, true], [1440, 900, false]]) {
      failures += await audit(browser, ...args);
    }
    process.exitCode = failures ? 1 : 0;
  } finally {
    await browser.close();
  }
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
