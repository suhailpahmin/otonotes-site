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
    const jsonLdScripts = [...document.querySelectorAll('script[type="application/ld+json"]')];
    const downloadUrlInJsonLd = jsonLdScripts.some(el => el.textContent.includes('downloadUrl'));
    const faqSchemaInJsonLd = jsonLdScripts.some(el => el.textContent.includes('FAQPage'));
    const waitlistForms = document.querySelectorAll('form[data-waitlist]').length;
    const bodyText = document.body.innerText || '';
    const hasEmDash = bodyText.includes('\u2014') || bodyText.includes('\u2013');
    const bodyFont = getComputedStyle(document.body).fontFamily;
    const visibleEn = [...document.querySelectorAll('[data-en]')].filter(el => el.offsetWidth > 0).length;
    const visibleMs = [...document.querySelectorAll('[data-ms]')].filter(el => el.offsetWidth > 0).length;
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
      faqSchemaInJsonLd,
      waitlistForms,
      hasEmDash,
      visibleEn,
      visibleMs,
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
  check(en.visibleEn > 0 && en.visibleMs === 0, `EN mode must hide all [data-ms] nodes, got en=${en.visibleEn}, ms=${en.visibleMs}`);
  check(en.phoneFrames <= 1, `expected at most 1 phone frame, found ${en.phoneFrames}`);
  check(en.storeLinks >= 3, `expected at least 3 App Store links (header, hero, closing), found ${en.storeLinks}`);
  check(en.comingSoonPills === 0, `expected 0 Coming Soon pills after release, found ${en.comingSoonPills}`);
  check(en.badges.length === 2, `expected 2 official download badges (hero, closing), found ${en.badges.length}`);
  for (const b of en.badges) {
    check(b.loaded && b.src.endsWith('download-on-the-app-store-en.svg'), `badge artwork should be Apple's download file and load, got ${JSON.stringify(b)}`);
    check(b.height >= 40, `badge must be at least 40px high on screen, got ${b.height}`);
  }
  check(en.bannerMeta === 'app-id=6845540757', `Smart App Banner meta should be active, got "${en.bannerMeta}"`);
  check(en.downloadUrlInJsonLd, 'JSON-LD downloadUrl must be present after release');
  check(en.faqSchemaInJsonLd, 'JSON-LD FAQPage schema must be present');
  check(en.waitlistForms === 0, `expected 0 waitlist forms post-launch, found ${en.waitlistForms}`);
  check(!en.hasEmDash, 'rendered page text should contain zero em-dashes or en-dashes');
  check(!/coming soon/i.test(en.bodyText), 'EN page text should not say "Coming soon"');
  check(!/pre-?order|expected 25 january/i.test(en.bodyText), 'EN page text must not mention pre-order or the expected date');
  check(en.bodyFont.includes('Manrope'), `expected Manrope font, got ${en.bodyFont}`);

  if (out && [320, 390, 1440].includes(width)) {
    await page.screenshot({ path: path.join(out, `${width}-01-hero.png`) });
  }

  // Test Hero mode toggle (Private -> Accurate -> Private) & verify Private has no Speaker labels while Accurate does
  const privateVisibleCaps = await page.locator('.hero-cap-private:visible').count();
  const accurateVisibleBefore = await page.locator('.hero-cap-accurate:visible').count();
  check(privateVisibleCaps === 3 && accurateVisibleBefore === 0, `Private mode should show 3 private captions and 0 accurate captions, got ${privateVisibleCaps}/${accurateVisibleBefore}`);
  const accurateBtn = page.locator('[data-hero-mode="accurate"]');
  await (mobile ? accurateBtn.tap() : accurateBtn.click());
  await page.waitForFunction(() => document.querySelector('#hero-3d-stage').getAttribute('data-mode') === 'accurate', null, { timeout: 2000 }).catch(() => {});
  const heroModeAfter = await page.locator('#hero-3d-stage').getAttribute('data-mode');
  const accurateVisibleAfter = await page.locator('.hero-cap-accurate:visible').count();
  check(heroModeAfter === 'accurate' && accurateVisibleAfter === 3, `hero mode should switch to accurate with 3 speaker captions, got ${heroModeAfter} (${accurateVisibleAfter})`);
  const privateBtn = page.locator('[data-hero-mode="private"]');
  await (mobile ? privateBtn.tap() : privateBtn.click());
  await page.waitForFunction(() => document.querySelector('#hero-3d-stage').getAttribute('data-mode') === 'private', null, { timeout: 2000 }).catch(() => {});

  // Test interactive Summary Template switcher
  const clientTab = page.locator('.tpl-chip[data-tpl="sales"]');
  await clientTab.scrollIntoViewIfNeeded();
  await (mobile ? clientTab.tap() : clientTab.click());
  await page.waitForFunction(() => document.querySelector('#tpl-card-title').textContent.includes('Sales'), null, { timeout: 5000 }).catch(() => {});
  const tplTitle = await page.locator('#tpl-card-title').textContent();
  check(tplTitle.includes('Sales'), `template switcher failed, title=${tplTitle}`);

  // Test Translated Subtitles (Pro) toggle
  const subToggle = page.locator('#subtitle-toggle-btn');
  await subToggle.scrollIntoViewIfNeeded();
  await (mobile ? subToggle.tap() : subToggle.click());
  const subPressed = await subToggle.getAttribute('aria-pressed');
  const trVisible = await page.locator('.bubble-tr:visible').count();
  check(subPressed === 'true' && trVisible >= 3, `Translated subtitles toggle failed: pressed=${subPressed}, visible=${trVisible}`);

  // Test Interactive Tap-to-Replay line click & speed cycle
  const replayLine2 = page.locator('[data-replay-line="2"]');
  await replayLine2.scrollIntoViewIfNeeded();
  await (mobile ? replayLine2.tap() : replayLine2.click());
  const replayTs = await page.locator('#replay-current-time').textContent();
  check(replayTs.trim() === '02:41', `Tap-to-replay jump failed, got ${replayTs}`);
  const speedBtn = page.locator('#replay-speed-btn');
  await (mobile ? speedBtn.tap() : speedBtn.click());
  const speedAfter = await speedBtn.textContent();
  check(speedAfter.trim() === '2x', `Tap-to-replay speed cycle failed, got ${speedAfter}`);

  // Test interactive Ask Oto prompt pills
  const launchAsk = page.locator('[data-ask="launch"]');
  await launchAsk.scrollIntoViewIfNeeded();
  const askSwitched = () => page.waitForFunction(() => document.querySelector('#ask-q-text').textContent.toLowerCase().includes('launch'), null, { timeout: 2000 }).then(() => true, () => false);
  await (mobile ? launchAsk.tap() : launchAsk.click());
  if (!(await askSwitched())) {
    await launchAsk.scrollIntoViewIfNeeded();
    await (mobile ? launchAsk.tap() : launchAsk.click());
    await askSwitched();
  }
  const askQ = await page.locator('#ask-q-text').textContent();
  check(askQ.toLowerCase().includes('launch'), `Ask Oto prompt switch failed, q=${askQ}`);

  // Test Interactive FAQ filter & accordion
  const faqPrivacyBtn = page.locator('[data-faq-filter="privacy"]');
  await faqPrivacyBtn.scrollIntoViewIfNeeded();
  await (mobile ? faqPrivacyBtn.tap() : faqPrivacyBtn.click());
  const visiblePrivacyFaqs = await page.locator('.faq-item:visible').count();
  check(visiblePrivacyFaqs === 4, `FAQ privacy filter should show 4 items, got ${visiblePrivacyFaqs}`);
  const faqAllBtn = page.locator('[data-faq-filter="all"]');
  await (mobile ? faqAllBtn.tap() : faqAllBtn.click());
  const visibleAllFaqs = await page.locator('.faq-item:visible').count();
  check(visibleAllFaqs === 12, `FAQ all filter should show 12 items, got ${visibleAllFaqs}`);
  const q6Btn = page.locator('button[aria-controls="faq-a6"]');
  await q6Btn.scrollIntoViewIfNeeded();
  await (mobile ? q6Btn.tap() : q6Btn.click());
  check((await q6Btn.getAttribute('aria-expanded')) === 'true', 'FAQ Q6 accordion should expand on click');

  // Test BM language switch
  await page.evaluate(() => scrollTo(0, 0));
  const bm = page.locator('button[data-set=ms]');
  await (mobile ? bm.tap() : bm.click());
  await page.waitForFunction(() => document.documentElement.lang === 'ms' && document.querySelector('#tpl-card-title').textContent.includes('Jualan'), null, { timeout: 5000 }).catch(() => {});
  const ms = await inspect();
  check(ms.language === 'ms', 'BM toggle should switch the page language');
  check(ms.visibleMs > 0 && ms.visibleEn === 0, `BM mode must hide all [data-en] nodes, got en=${ms.visibleEn}, ms=${ms.visibleMs}`);
  check(!ms.hasEmDash, 'BM rendered text should contain zero em-dashes or en-dashes');
  check(!/akan datang/i.test(ms.bodyText), 'BM page text should not say "Akan datang"');
  check(!/prapesan|dijangka/i.test(ms.bodyText) && ms.bodyText.includes('Muat turun'), 'BM page text must not say Prapesan or Dijangka and should say Muat turun');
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
      ['04-tap-replay', '#feature-tap-replay'],
      ['05-ask-oto', '#feature-ask-oto'],
      ['06-otto-room', '#feature-otto-room'],
      ['07-native-ios', '#feature-native-ios'],
      ['08-app-preview', '#app-preview'],
      ['09-plans', '#plans'],
      ['10-faq', '#faq'],
      ['11-download', '#download']
    ];
    for (const [slug, sel] of sections) {
      await page.locator(sel).scrollIntoViewIfNeeded();
      await page.waitForTimeout(500);
      await page.screenshot({ path: path.join(out, `${width}-${slug}.png`) });
    }
  }

  if (out) {
    await fs.writeFile(path.join(out, `${width}x${height}.json`), JSON.stringify({ en, ms, screens, failures }, null, 2));
  }
  console.log(`${width}x${height}: ${failures.length ? failures.join('\n  ') : `${screens.length} app screens, App Store CTAs, FAQ, Tap-to-Replay, Subtitles, Manrope, 0 em-dashes, i18n & mobile layout passed`}`);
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
