#!/usr/bin/env node

import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const design = readFileSync('DESIGN.md', 'utf8');
const styles = [
  readFileSync('public/styles.css', 'utf8'),
  readFileSync('public/refinements.css', 'utf8'),
].join('\n');
const html = readFileSync('public/index.html', 'utf8');
const failures = [];

const contractTokens = new Map([
  ['--paper', '#f9faf4'], ['--ink', '#193924'], ['--moss', '#5f8647'],
  ['--marker', '#9ac44b'], ['--blue', '#5fa1cf'], ['--ice', '#e5f1f9'],
]);

for (const heading of [
  '## Source And Intent',
  '## Design Tokens',
  '## Typography',
  '## Layout And Rhythm',
  '## Motion',
  '## Enforcement',
]) {
  if (!design.includes(heading)) failures.push(`DESIGN.md is missing ${heading}`);
}

for (const [token, value] of contractTokens) {
  if (!design.includes(`${token}: ${value};`)) {
    failures.push(`DESIGN.md must define ${token} as ${value}`);
  }
}

let stagedDiff = '';
try {
  stagedDiff = execFileSync(
    'git',
    ['diff', '--cached', '--unified=0', '--', 'public', 'DESIGN.md'],
    { encoding: 'utf8' },
  );
} catch {
  failures.push('Could not inspect the staged frontend diff.');
}

const addedLines = stagedDiff.split('\n').flatMap((line) => {
  return line.startsWith('+') && !line.startsWith('+++') ? [line.slice(1)] : [];
});

const forbiddenAdditions = [
  [/transition\s*:\s*all\b/i, 'Use explicit transition properties instead of transition: all.'],
  [/box-shadow\s*:(?!\s*none)/i, 'The design contract does not use shadows for elevation.'],
  [/backdrop-filter\s*:/i, 'The design contract does not use glass effects.'],
  [/letter-spacing\s*:\s*-\d/i, 'The design contract uses zero letter spacing.'],
];

for (const line of addedLines) {
  for (const [pattern, message] of forbiddenAdditions) {
    if (pattern.test(line)) failures.push(`${message} Added line: ${line.trim()}`);
  }
}

for (const [name, value] of contractTokens) {
  if (!styles.includes(name + ': ' + value + ';')) failures.push('Check CSS token ' + name);
}

if (!styles.includes('color-scheme: light') || !html.includes('<meta name="theme-color" content="#193924"')) {
  failures.push('The page theme must match the green opening.');
}
for (const token of ['var(--paper)', 'var(--ink)', 'var(--marker)', 'prefers-reduced-motion']) {
  if (!styles.includes(token)) failures.push('Missing design rule: ' + token);
}

if (failures.length > 0) {
  console.error(`Design-system check failed with ${failures.length} issue${failures.length === 1 ? '' : 's'}:`);
  for (const failure of failures) console.error(`- ${failure}`);
  process.exit(1);
}

console.log('Design-system contract and staged frontend diff passed.');
