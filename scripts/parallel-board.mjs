// Draw the README from the same twenty rows as the CLI.
import { readFileSync, writeFileSync } from 'node:fs';
import { parallelCase } from '../lib/parallel.mjs';

const docs = name => new URL('../docs/' + name, import.meta.url);
// The README illustration keeps its original sprite, independent of the interactive replay.
const boardSprite = `      <g transform="translate(346 45) scale(2.4)">
        <path fill="#fd9992" d="M16 14h2v-3h1V9h-2V8h3v6h-2v1h-3zm-9 1h2v2H6v-1h1zm5 0h2v1h1v1h-3z"/>
        <path fill="#b9b9d2" d="M4 7H3V4h1V3h3v1h1v2h1V3h1V2h4v1h1v4h-1v1h2v2h1v4h-2v1H4v-1H2v-1H1v-2h1v-1h1V8h1z"/>
        <path fill="#ffc4c1" d="M11 4h2v3h-3V5h1zM0 11h2v2H0zM4 4h2v2H4z"/>
        <path fill="#191f38" d="M5 9h2v2H5z"/>
        <path fill="#d7d8eb" d="M3 12h5v1h6v1H4v-1H3zM10 2h4v1h-4zM4 3h3v1H4z"/>
      </g>
`;
const sky = readFileSync(docs('parallel.html'), 'utf8').match(/<svg class="sky"[^>]*>([\s\S]*?)<\/svg>/)[1].trim()
  .replace('      <g transform="translate(326 69)">', hit => boardSprite + hit);
const { scenarios } = parallelCase();
const letters = 'ABC';
const key = scenarios.map(({ matchedRows, eligibleRows }, i) =>
  letters[i] + ' matches ' + matchedRows + ' of ' + eligibleRows).join('. ');
const rows = scenarios.map(({ rows, matchedRows, eligibleRows }, i) => {
  const squares = rows.map(({nextDate}, j) => {
    const x = 40 + j * 8;
    return nextDate
      ? `<path d="M${x} 0h6v8h-6z" fill="#64e9c9"/><path d="M${x} 0h6v1h-6z" fill="#baffdf"/>`
      : `<path d="M${x} 0h6v8h-6z" fill="#465578"/><path d="M${x+1} 1h4v6h-4z" fill="#172844"/>`;
  });
  return `<g transform="translate(0 ${34+19*i})">
    <text x="19" y="8" fill="#ffcb8b">${letters[i]}</text>
    ${squares.join('')}
    <text x="208" y="8" fill="#d4e8ff">${matchedRows}/${eligibleRows}</text>
  </g>`;
});
const board = `<svg xmlns="http://www.w3.org/2000/svg" width="1260" height="312" viewBox="0 0 420 104" role="img">
<title>Uncle Watch · Find the original timeline</title>
<desc>Each lit square marks a sale row followed by an eligible 8-K filing within 30 days. ${key}.</desc>
<style>
@keyframes blink{0%,70%,100%{opacity:1}82%{opacity:.22}}
.blink,.spark{animation:blink 3s steps(4) infinite}.spark{animation-delay:-1.4s}
@media(prefers-reduced-motion:reduce){*{animation:none!important}}
</style>
<defs><linearGradient id="horizon" x2="0" y2="1"><stop stop-color="#0a172e"/><stop offset="1" stop-color="#425078"/></linearGradient>
<linearGradient id="shade"><stop stop-color="#0c172c"/><stop offset=".76" stop-color="#0c172c" stop-opacity=".94"/><stop offset="1" stop-color="#0c172c" stop-opacity="0"/></linearGradient></defs>
<g shape-rendering="crispEdges">
<rect width="420" height="104" fill="url(#horizon)"/>${sky}
<rect width="306" height="104" fill="url(#shade)"/>
</g>
<g font-family="ui-monospace, Menlo, monospace" font-size="11" font-weight="bold">
  <text x="18" y="22" fill="#e2f9f5" font-size="12" letter-spacing="2">PARALLEL TIMELINES</text>
  ${rows.join('\n  ')}
</g>
</svg>\n`;
if (process.argv.includes('--check')) {
  if (readFileSync(docs('board.svg'), 'utf8') !== board) throw new Error('Run node scripts/parallel-board.mjs');
} else {
  writeFileSync(docs('board.svg'), board);
}
