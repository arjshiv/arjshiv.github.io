#!/usr/bin/env node

import { launchBrowser } from './playwright-browser.mjs';

const target = process.argv[2] || 'http://127.0.0.1:4173';
const browser = await launchBrowser();
const failures = [];

for (const viewport of [
  { name: 'desktop', width: 1792, height: 1000 },
  { name: 'tablet', width: 900, height: 1000 },
  { name: 'mobile', width: 390, height: 844 },
  { name: 'narrow', width: 320, height: 640 },
]) {
  const page = await browser.newPage({ viewport });
  await page.goto(target, { waitUntil: 'networkidle' });
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.locator('.portrait.ready').waitFor();
  await page.waitForTimeout(120);
  const result = await page.evaluate(() => {
    const rect = (selector) => {
      const element = document.querySelector(selector);
      if (!element) return null;
      const r = element.getBoundingClientRect();
      return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width, height: r.height };
    };
    const title = rect('.hero h1');
    const portrait = rect('.portrait');
    const primaryAction = rect('.email');
    const navWrapped = innerWidth > 760 && [...document.querySelectorAll('#links a')].some(link =>
      Math.abs(link.getBoundingClientRect().top - document.querySelector('#story').getBoundingClientRect().top) > 12);
    const founderNote = rect('.hero-copy p');
    const overflow = Math.round(document.documentElement.scrollWidth - window.innerWidth);
    const portraitOutsideViewport = portrait.left < 0 || portrait.right > window.innerWidth;
    // Ignore the clear canvas margins, but never let ink touch the copy.
    const canvas = document.querySelector('.portrait canvas');
    const factor = canvas.width / portrait.width;
    const overlapsInk = bounds => {
      const x = Math.max(0, bounds.left-portrait.left);
      const y = Math.max(0, bounds.top-portrait.top);
      const w = Math.min(bounds.right-portrait.left,portrait.width)-x;
      const h = Math.min(bounds.bottom-portrait.top,portrait.height)-y;
      if (w*factor < 1 || h*factor < 1) return false;
      const patch = canvas.getContext('2d').getImageData(x*factor,y*factor,w*factor,h*factor);
      return patch.data.some((v,i) => i%4===3 && v>128);
    };
    const mobileActionBelowFold = window.innerWidth <= 390 && (!primaryAction || primaryAction.bottom > window.innerHeight);
    const sceneMiss = [...document.querySelectorAll('.print, .portrait canvas')].some(canvas => {
      const pixels = canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data;
      let count = 0;
      for(let i=3;i<pixels.length;i+=4) if (pixels[i]) count++;
      return count < 1000 || count === pixels.length / 4;
    });
    const sceneHidden = [...document.querySelectorAll('canvas')].every(canvas => canvas.getAttribute('aria-hidden') === 'true' || canvas.closest('[aria-label]'));
    return { overflow, navWrapped, heroOverlap: Number(overlapsInk(title)), founderOverlap: Number(overlapsInk(founderNote)), portraitOutsideViewport, mobileActionBelowFold, sceneMiss, sceneHidden };
  });
  if (result.overflow !== 0) failures.push(viewport.name + ': horizontal overflow ' + result.overflow + 'px');
  if (result.navWrapped) failures.push(viewport.name + ': navigation wraps to another line.');
    if (result.heroOverlap !== 0) failures.push(viewport.name + ': hero title overlaps portrait');
    if (result.founderOverlap !== 0) failures.push(viewport.name + ': founder note overlaps portrait');
    if (result.portraitOutsideViewport) failures.push(viewport.name + ': portrait leaves the viewport');
    if (result.mobileActionBelowFold) failures.push(viewport.name + ': primary action falls below the first viewport');
    if (result.sceneMiss) failures.push(viewport.name + ': missing halftone artwork');
    if (!result.sceneHidden) failures.push(viewport.name + ': decorative scene enters the accessibility tree');
  for (const canvas of await page.locator('.print').all()) {
    await canvas.scrollIntoViewIfNeeded();
    const visible = await canvas.evaluate(c => c.getContext('2d').getImageData(0,0,c.width,c.height).data.some(v => v>0));
    if (!visible) failures.push(viewport.name + ': empty chapter print');
  }
  if (viewport.width <= 760) {
    await page.locator('.menu').click();
    if (!await page.locator('#story').isVisible()) failures.push('Menu failed to open');
    await page.keyboard.press('Escape');
    if (await page.locator('#story').isVisible()) failures.push('Menu failed to close');
  }
  await page.close();
}

await browser.close();

if (failures.length) {
  console.error('Layout check failed:');
  for (const failure of failures) console.error('- ' + failure);
  process.exit(1);
}

console.log('Layout check passed.');
