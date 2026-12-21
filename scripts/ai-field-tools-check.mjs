#!/usr/bin/env node

import { launchBrowser } from './playwright-browser.mjs';

const target = process.argv[2] || 'http://127.0.0.1:4173';
const browser = await launchBrowser();
const errors = [];
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });

await page.route('https://www.youtube-nocookie.com/**', async (route) => {
  await new Promise((resolve) => setTimeout(resolve, 120));
  await route.fulfill({
    contentType: 'text/html',
    body: '<!doctype html><title>Test video</title>',
  });
});

page.on('console', (message) => {
  if (message.type() === 'error') errors.push(message.text());
});
page.on('pageerror', (error) => errors.push(error.message));

await page.goto(target, { waitUntil: 'networkidle' });

const desktop = await page.evaluate(() => ({
  profile: JSON.parse(document.querySelector('script[type="application/ld+json"]').textContent)['@graph'],
  nodes: document.querySelectorAll('*').length,
  height: document.documentElement.scrollHeight,
  overflow: document.documentElement.scrollWidth - window.innerWidth,
  heading: document.querySelector('h1')?.textContent || '',
  contact: document.querySelector('#contact a')?.href,
  commandPalette: Boolean(document.querySelector('.command-launcher, #site-command-palette')),
  toolLab: Boolean(document.querySelector('#ai-field-tools')),
  preservedAnchors: ['work', 'residesk-loop', 'background', 'links', 'site-contact', 'faq']
    .every((id) => Boolean(document.getElementById(id))),
  repeatedCopy: /\b(\w+)\s+\1\s+\1\b/i.test(document.body.innerText),
  directionalArrows: [...document.querySelectorAll('.direction-arrow')].every((arrow) => (
    arrow.getAttribute('aria-hidden') === 'true'
    && (arrow.classList.contains('is-down') || arrow.classList.contains('is-external'))
  )),
}));

await page.locator('#notes').click();
await page.waitForURL('**/archive/#notes');
const press = await page.locator('.link-list > a').evaluateAll(links => links.map(a => a.href));
const firstVideoShell = page.locator('.video-shell').first();
await firstVideoShell.locator('[data-video-id]').click();
const loadingState = await firstVideoShell.getAttribute('data-video-state');
const iframe = await firstVideoShell.locator('iframe').getAttribute('src');
await page.waitForFunction(() => document.querySelector('.video-shell')?.dataset.videoState === 'ready');
await firstVideoShell.locator('.video-facade').waitFor({ state: 'detached' });

await page.setViewportSize({ width: 390, height: 844 });
await page.goto(target, { waitUntil: 'networkidle' });
const mobile = await page.evaluate(() => ({
  overflow: document.documentElement.scrollWidth - window.innerWidth,
  height: document.documentElement.scrollHeight,
}));

const noScript = await browser.newPage({
  viewport: { width: 390, height: 844 },
  javaScriptEnabled: false,
});
await noScript.goto(target, { waitUntil: 'networkidle' });
const noScriptText = await noScript.locator('main').innerText();

const reducedMotion = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
await reducedMotion.emulateMedia({ reducedMotion: 'reduce' });
await reducedMotion.goto(new URL("/archive/", target).href, { waitUntil: 'networkidle' });
const reducedTransforms = await reducedMotion.evaluate(() => {
  const videoImage = document.querySelector('.video-facade img');
  const arrow = document.querySelector('.direction-arrow');
  const articleTitle = document.querySelector('.link-list strong');
  return [videoImage, arrow, articleTitle].map((element) => getComputedStyle(element).transform);
});

await browser.close();

const failures = [];
const person = desktop.profile.find(item => item['@type'] === 'Person');
const profile = desktop.profile.find(item => item['@type'] === 'ProfilePage');
if (!person || profile?.mainEntity?.['@id'] !== person['@id'] || person.name !== desktop.heading
  || 'mailto:' + person.email !== desktop.contact) failures.push('Check public identity and profile markup.');
if (!press.includes('https://www.dojonetworks.com/blog/what-multifamily-residents-think-about-wi-fi') || !press.includes('https://hackernoon.com/as-ai-models-converge-system-design-becomes-the-differentiator')) {
  failures.push('Missing the full Wi-Fi report or published AI essay.');
}
if (desktop.nodes > 350) failures.push('DOM contains ' + desktop.nodes + ' nodes, expected at most 350.');
if (desktop.height > 12000) failures.push('Desktop page is ' + desktop.height + 'px tall, expected at most 12000px.');
if (desktop.overflow !== 0) failures.push('Desktop overflow is ' + desktop.overflow + 'px.');
if (desktop.heading !== 'Arjun Kannan') failures.push('Founder name did not render.');
if (desktop.contact !== 'mailto:me@arjunkannan.com') failures.push('Check the public email address.');
for (const href of press) {
  const url = new URL(href);
  if (url.protocol !== 'https:' || /^\/(?:press-and-media\/|event\/.*)?$/.test(url.pathname)) {
    failures.push('Expected a direct publication link: ' + href);
  }
}
if (desktop.commandPalette) failures.push('Old command palette remains in the page.');
if (desktop.toolLab) failures.push('Old tool lab remains in the page.');
if (!desktop.preservedAnchors) failures.push('One or more legacy anchors are missing.');
if (desktop.repeatedCopy) failures.push('Repeated three-word copy bug remains in visible text.');
if (!desktop.directionalArrows) failures.push('One or more directional arrows lacks normalized decorative markup.');
if (loadingState !== 'loading') failures.push('Video facade did not enter its loading state before the embed loaded.');
if (!iframe?.includes('youtube-nocookie.com/embed/LIsSQ_8ZZIw')) failures.push('Video facade did not create the privacy-enhanced embed.');
if (mobile.overflow !== 0) failures.push('Mobile overflow is ' + mobile.overflow + 'px.');
if (mobile.height > 12000) failures.push('Mobile page is ' + mobile.height + 'px tall, expected at most 12000px.');
if (!['ResiDesk', 'Cornell', 'BlackRock', 'Climb Credit'].every(name => noScriptText.includes(name))) {
  failures.push('Core story is not readable with JavaScript disabled.');
}
if (reducedTransforms.some((transform) => transform !== 'none')) failures.push('Reduced motion did not remove movement transforms.');
if (errors.length) failures.push('Console/page errors: ' + errors.join(' | '));

if (failures.length) {
  console.error('Simplified site check failed:');
  for (const failure of failures) console.error('- ' + failure);
  process.exit(1);
}

console.log('Simplified site check passed.');
