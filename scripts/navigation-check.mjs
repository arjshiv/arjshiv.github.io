import assert from 'node:assert/strict';
import { webkit } from 'playwright';
import { launchBrowser } from './playwright-browser.mjs';

const target = process.argv[2] || 'http://127.0.0.1:4173';
const useWebKit = process.env.BROWSER === 'webkit';
const browser = useWebKit ? await webkit.launch() : await launchBrowser();
const sizes = [
  [320, 568], [360, 800], [375, 667], [390, 844], [393, 852],
  [412, 915], [430, 932], [667, 375], [844, 390], [760, 960],
  [761, 960], [768, 1024], [820, 1180], [1180, 820], [1024, 1366],
];

async function check(page, open = false) {
  const result = await page.evaluate(() => {
    const { width, offsetLeft } = visualViewport;
    const header = document.querySelector('header').getBoundingClientRect();
    const issues = [];
    if (header.left < offsetLeft - 1 || header.right > width + offsetLeft + 1) issues.push('clipped header');
    if (document.documentElement.scrollWidth > innerWidth) issues.push('page overflow');
    const menu = document.querySelector('.menu');
    const compact = Math.floor(width) <= 760;
    if (menu.hidden === compact) issues.push('wrong navigation mode');
    const links = [...document.querySelectorAll('.site-nav-links a')];
    for (const node of document.querySelectorAll('.site-nav a, .menu')) {
      const r = node.getBoundingClientRect();
      if (!r.width) continue;
      const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
      if (r.left < header.left || r.right > header.right || !node.contains(hit)) issues.push(node.textContent);
    }
    return { issues, compact, visible: links.filter(link => link.offsetWidth).length };
  });
  assert.deepEqual(result.issues, [], page.url() + ' ' + JSON.stringify(page.viewportSize()) + ': ' + result.issues);
  assert.equal(result.visible, !result.compact || open ? 5 : 0);
  return result.compact;
}

try {
  for (const path of ['/', '/archive/']) {
    const page = await browser.newPage({
      isMobile: true, hasTouch: true, deviceScaleFactor: 2, reducedMotion: 'reduce',
    });
    await page.goto(new URL(path, target).href);
    await page.evaluate(() => document.fonts.ready);
    const cdp = !useWebKit && await page.context().newCDPSession(page);
    for (const [width, height] of sizes) {
      await page.setViewportSize({ width, height });
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      if (await check(page)) {
        await page.locator('.menu').tap();
        await check(page, true);
        await page.keyboard.press('Escape');
        await check(page);
      }
      if (cdp && [390, 820].includes(width)) {
        await cdp.send('Emulation.setPageScaleFactor', { pageScaleFactor: 1.12 });
        await page.waitForFunction(() => document.querySelector('header').offsetWidth < visualViewport.width);
        assert.ok(await check(page));
        await page.locator('.menu').tap();
        await check(page, true);
        await page.keyboard.press('Escape');
        await cdp.send('Emulation.setPageScaleFactor', { pageScaleFactor: 1 });
      }
    }
    await page.close();
  }
  console.log('Navigation passed on both pages at ' + sizes.length + ' touch sizes in ' + browser.browserType().name());
} finally {
  await browser.close();
}
