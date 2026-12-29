import { withMouse } from './mouse.mjs';
import { readFileSync, writeFileSync } from 'node:fs';
import { readCase } from '../lib/cases.mjs';
const out = new URL('../docs/footnotes.html', import.meta.url);
const source = name => readFileSync(new URL(name, import.meta.url), 'utf8');
const html = withMouse(source('footnotes-template.html'))
  .replace('@@DATA@@', () => JSON.stringify(readCase('4')).replaceAll('<', '\\u003c'));
if (process.argv.includes('--check')) {
  if (readFileSync(out, 'utf8') !== html) throw new Error('Rebuild with node scripts/footnotes.mjs');
} else writeFileSync(out, html);
