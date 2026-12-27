#!/usr/bin/env node

import { launchBrowser } from './playwright-browser.mjs';

const target = process.argv[2] || 'http://127.0.0.1:4173';
const maxInitialBytes = Number(process.env.PERF_MAX_INITIAL_BYTES || 380000);
const maxCssBytes = Number(process.env.PERF_MAX_CSS_BYTES || 30000);
const maxInitialJsBytes = Number(process.env.PERF_MAX_INITIAL_JS_BYTES || 16000);
const maxDomNodes = Number(process.env.PERF_MAX_DOM_NODES || 300);
const maxArtworkBytes = Number(process.env.PERF_MAX_ARTWORK_BYTES || 110000);

const browser = await launchBrowser();
const results = [];

for (const viewport of [
  { name: 'desktop', width: 1440, height: 1100 },
  { name: 'mobile', width: 390, height: 900 },
]) {
  const page = await browser.newPage({ viewport });
  await page.goto(target, { waitUntil: 'networkidle' });
  const result = await page.evaluate(() => {
    const resources = performance.getEntriesByType('resource').map((resource) => ({
      name: resource.name,
      transferSize: resource.transferSize,
      encodedBodySize: resource.encodedBodySize,
      duration: resource.duration,
    }));
    const css = resources.filter((resource) => {
      try {
        return new URL(resource.name).pathname.endsWith('.css');
      } catch {
        return false;
      }
    });
    const initialJs = resources.filter((resource) => resource.name.endsWith('.js'));
    const artwork = resources.filter((resource) => /\/assets\/(chapters|landscape-1)\.(avif|webp)$/.test(new URL(resource.name).pathname));
    return {
      resources,
      cssBytes: css.reduce((sum, resource) => sum + resource.encodedBodySize, 0),
      initialJsBytes: initialJs.reduce((sum, resource) => sum + resource.encodedBodySize, 0),
      initialBytes: resources.reduce((sum, resource) => sum + resource.encodedBodySize, 0),
      aiLoadedInitially: resources.some((resource) => resource.name.endsWith('/ai-field-tools.js')),
      domNodes: document.querySelectorAll('*').length,
      artworkCount: artwork.length,
      largestArtwork: Math.max(0, ...artwork.map((resource) => resource.encodedBodySize)),
    };
  });
  results.push({ viewport: viewport.name, ...result });
  await page.close();
}

await browser.close();

const failures = [];
for (const result of results) {
  if (result.initialBytes > maxInitialBytes) failures.push(`${result.viewport}: initial resource bytes ${result.initialBytes} > ${maxInitialBytes}`);
  if (result.cssBytes > maxCssBytes) failures.push(`${result.viewport}: CSS bytes ${result.cssBytes} > ${maxCssBytes}`);
  if (result.initialJsBytes > maxInitialJsBytes) failures.push(`${result.viewport}: initial JS bytes ${result.initialJsBytes} > ${maxInitialJsBytes}`);
  if (result.aiLoadedInitially) failures.push(`${result.viewport}: AI tools script loaded before the AI section was near the viewport`);
  if (result.domNodes > maxDomNodes) failures.push(`${result.viewport}: DOM nodes ${result.domNodes} > ${maxDomNodes}`);
  if (result.artworkCount !== 2) failures.push(`${result.viewport}: loaded ${result.artworkCount} print sources, expected 2`);
  if (result.largestArtwork > maxArtworkBytes) failures.push(`${result.viewport}: largest artwork ${result.largestArtwork} > ${maxArtworkBytes}`);
}

console.log(JSON.stringify(results.map(({ viewport, initialBytes, cssBytes, initialJsBytes, aiLoadedInitially, domNodes, artworkCount, largestArtwork }) => ({
  viewport,
  initialBytes,
  cssBytes,
  initialJsBytes,
  aiLoadedInitially,
  domNodes,
  artworkCount,
  largestArtwork,
})), null, 2));

if (failures.length) {
  console.error('Performance check failed:');
  for (const failure of failures) console.error(`- ${failure}`);
  process.exit(1);
}

console.log('Performance check passed.');
