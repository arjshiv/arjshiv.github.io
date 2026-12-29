#!/usr/bin/env node

import { launchBrowser } from './playwright-browser.mjs';

const target = process.argv[2] || 'http://127.0.0.1:4173';
const browser = await launchBrowser();
const failures = [];
const stubVideo = async (page) => {
  await page.route('https://www.youtube-nocookie.com/**', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 180));
    await route.fulfill({
      contentType: 'text/html',
      body: '<!doctype html><title>Test video</title>',
    });
  });
};

const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
await stubVideo(page);
await page.goto(target, { waitUntil: 'networkidle' });
await page.waitForTimeout(250);

const stamp = page => page.locator('.portrait canvas').evaluate(canvas => {
  const pixels = canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data;
  let hash = 0;
  for (let i=3; i<pixels.length; i+=4) hash = Math.imul(hash ^ pixels[i], 16777619);
  return hash;
});
const move = async (page, top) => {
  await page.evaluate(y => scrollTo({top:y,behavior:'instant'}),top);
  await page.waitForTimeout(200);
};
await page.locator('.portrait.ready').waitFor();
const before = await stamp(page);
await move(page,420);
if (before === await stamp(page)) failures.push('Portrait does not disperse.');
await move(page,0);
await page.locator('.motion').click();
if (await page.locator('.motion').getAttribute('aria-label') !== 'Play animation') failures.push('Pause failed.');
const paused = await stamp(page);
await move(page,420);
if (paused !== await stamp(page)) failures.push('Portrait changed while paused.');
for (const [i, id] of ['cornell', 'blackrock', 'climb', 'residesk-loop'].entries()) {
  const link = page.locator('.track a').nth(i);
  await link.click();
  await page.waitForURL('**/#' + id);
  await page.locator('.track a[aria-current][href="#' + id + '"]').waitFor();
  await page.waitForFunction(id => Math.abs(document.getElementById(id).getBoundingClientRect().top) < 2, id);
  const chapter = page.locator('#' + id);
  if (await link.innerText() !== await chapter.locator('h2').innerText()) failures.push('Wrong timeline marker for ' + id);
}
await move(page,0);

const archive = new URL('/archive/', target).href;
await page.locator('#story').click();
await page.waitForURL(archive + '#story');
await page.waitForLoadState('networkidle');

const articleTitle = page.locator('.link-list > a').first().locator('strong');
await articleTitle.scrollIntoViewIfNeeded();
const titleTransformBefore = await articleTitle.evaluate((node) => getComputedStyle(node).transform);
await page.locator('.link-list > a').first().hover();
await page.waitForTimeout(200);
const titleTransformAfter = await articleTitle.evaluate((node) => getComputedStyle(node).transform);
if (titleTransformAfter === titleTransformBefore || titleTransformAfter === 'none') {
  failures.push('Article title does not move on fine-pointer hover.');
}

const externalLink = page.locator('.text-link[href*="substack.com"]').first();
const externalArrow = externalLink.locator('.direction-arrow');
await externalLink.hover();
await page.waitForTimeout(180);
const arrowTransform = await externalArrow.evaluate((node) => getComputedStyle(node).transform);
if (arrowTransform === 'none') failures.push('External arrow does not give directional hover feedback.');

const videoCount = await page.locator('[data-video-id]').count();
if (videoCount !== 6) failures.push(`Talk archive has ${videoCount} videos, expected six.`);
const video = page.locator('[data-video-id]').first();
await video.scrollIntoViewIfNeeded();
await video.click();
await page.locator('.video-shell iframe').waitFor({ state: 'attached' });
await page.waitForFunction(() => document.querySelector('.video-shell')?.dataset.videoState === 'ready', null, { timeout: 10000 });
const iframeHost = await page.locator('.video-shell iframe').evaluate((node) => new URL(node.src).host);
if (iframeHost !== 'www.youtube-nocookie.com') failures.push(`Video iframe uses unexpected host ${iframeHost}.`);

const keyboardPage = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
await stubVideo(keyboardPage);
await keyboardPage.goto(archive, { waitUntil: 'networkidle' });
const keyboardStoryLink = keyboardPage.locator('.site-nav a[href="#story"]');
await keyboardStoryLink.focus();
await keyboardPage.keyboard.press('Enter');
const keyboardNav = await keyboardPage.evaluate(() => ({
  modality: document.documentElement.dataset.inputModality,
  scrollBehavior: getComputedStyle(document.documentElement).scrollBehavior,
  transitionDurations: [...document.querySelectorAll('.site-nav a')]
    .map((link) => getComputedStyle(link, '::after').transitionDuration),
}));
if (keyboardNav.modality !== 'keyboard') failures.push('Keyboard navigation did not set keyboard modality.');
if (keyboardNav.scrollBehavior !== 'auto') failures.push('Keyboard navigation still uses animated scrolling.');
if (keyboardNav.transitionDurations.some((duration) => duration !== '0s')) {
  failures.push(`Keyboard nav underline still animates: ${keyboardNav.transitionDurations.join(', ')}.`);
}

const keyboardVideo = keyboardPage.locator('[data-video-id]').first();
const keyboardVideoShell = keyboardPage.locator('.video-shell').first();
await keyboardVideo.scrollIntoViewIfNeeded();
await keyboardVideo.focus();
await keyboardPage.keyboard.press('Enter');
await keyboardPage.locator('.video-shell iframe').waitFor({ state: 'attached' });
const keyboardLoading = await keyboardPage.evaluate(() => {
  const shell = document.querySelector('.video-shell');
  const copy = document.querySelector('.video-copy');
  const image = document.querySelector('.video-facade img');
  const iframe = document.querySelector('.video-shell iframe');
  return {
    input: shell?.dataset.videoInput,
    state: shell?.dataset.videoState,
    copyOpacity: getComputedStyle(copy).opacity,
    imageTransform: getComputedStyle(image).transform,
    iframeTransition: getComputedStyle(iframe).transitionDuration,
  };
});
if (keyboardLoading.input !== 'keyboard') failures.push('Keyboard video activation was not classified as keyboard input.');
if (keyboardLoading.state !== 'loading') failures.push('Keyboard video did not retain its loading state for the test stub.');
if (keyboardLoading.copyOpacity !== '1') failures.push('Keyboard video activation fades the facade copy.');
if (keyboardLoading.imageTransform !== 'none') failures.push('Keyboard video activation transforms the facade image.');
if (keyboardLoading.iframeTransition !== '0s') failures.push('Keyboard video iframe still has a transition.');
await keyboardPage.locator('.video-shell[data-video-state="ready"]').waitFor();
await keyboardVideoShell.locator('.video-facade').waitFor({ state: 'detached' });

const spacePage = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
await stubVideo(spacePage);
await spacePage.goto(archive, { waitUntil: 'networkidle' });
const spaceVideo = spacePage.locator('[data-video-id]').first();
await spaceVideo.scrollIntoViewIfNeeded();
await spaceVideo.focus();
await spacePage.keyboard.down('Space');
const heldSpace = await spaceVideo.evaluate((node) => ({
  modality: document.documentElement.dataset.inputModality,
  transform: getComputedStyle(node).transform,
  transitionDuration: getComputedStyle(node).transitionDuration,
}));
await spacePage.keyboard.up('Space');
if (heldSpace.modality !== 'keyboard') failures.push('Held Space did not set keyboard modality.');
if (heldSpace.transform !== 'none') failures.push(`Held Space moves the video facade: ${heldSpace.transform}.`);
if (heldSpace.transitionDuration !== '0s') failures.push(`Held Space retains a ${heldSpace.transitionDuration} transition.`);

const reducedPage = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
await reducedPage.emulateMedia({ reducedMotion: 'reduce' });
await reducedPage.goto(archive, { waitUntil: 'networkidle' });
const reducedLink = reducedPage.locator('.text-link[href*="substack.com"]').first();
const reducedArrow = reducedLink.locator('.direction-arrow');
await reducedLink.hover();
await reducedPage.waitForTimeout(180);
const reducedArrowTransform = await reducedArrow.evaluate((node) => getComputedStyle(node).transform);
if (reducedArrowTransform !== 'none' && reducedArrowTransform !== 'matrix(1, 0, 0, 1, 0, 0)') {
  failures.push(`Reduced-motion arrow still moves: ${reducedArrowTransform}.`);
}
await reducedPage.goto(target, { waitUntil: 'networkidle' });
await reducedPage.locator('.portrait.ready').waitFor();
const still = await stamp(reducedPage);
await move(reducedPage,420);
if (still !== await stamp(reducedPage)) failures.push('Reduced motion still scatters the portrait.');

const mobilePage = await browser.newPage({ viewport: { width: 390, height: 844 } });
await mobilePage.goto(target, { waitUntil: 'domcontentloaded' });
const mark = mobilePage.locator('.wordmark b');
const docking = await mark.evaluate(node => node.getAnimations().some(a => a.animationName === 'dock'));
if (!docking) failures.push('The initial visit did not animate the mark.');
await mobilePage.locator('.menu').click();
if (await mobilePage.locator('.enter').count() || !await mobilePage.locator('#story').isVisible()) {
  failures.push('The intro blocked the menu or kept running after interaction.');
}
await mobilePage.locator('.site-nav-links a').first().click();
await mobilePage.waitForURL('**/#background');
await mobilePage.reload({ waitUntil: 'domcontentloaded' });
if (await mobilePage.locator('.enter').count()) failures.push('Deep links should skip the intro.');
await mobilePage.goto(archive, { waitUntil: 'networkidle' });
await mobilePage.locator('.menu').click();
await mobilePage.locator('.site-nav a[href="#press"]').click();
await mobilePage.waitForURL(archive + '#press');
const mobileOverflow = await mobilePage.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
if (mobileOverflow) failures.push('Motion enhancements introduce mobile horizontal overflow.');

await browser.close();

if (failures.length) {
  console.error('Animation check failed:');
  for (const failure of failures) console.error(`- ${failure}`);
  process.exit(1);
}

console.log('Animation check passed.');
