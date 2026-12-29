import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

for (const name of ['trace','footnotes','parallel']) {
  test(name + ' keeps the original mouse pixel paths, offline animation and motion opt-out', () => {
    const page = readFileSync(new URL('../docs/' + name + '.html', import.meta.url), 'utf8');
    const sprites = [...page.matchAll(/<svg data-mouse="idle"[^>]*aria-hidden="true"[^>]*>([\s\S]*?)<\/svg>/g)];
    assert.equal(sprites.length, 1);
    const art = sprites[0][1];
    // Pin the five original layers, excluding the ground shadow and animated spark.
    const paths = [...art.matchAll(/<path [^>]*?fill="(#[0-9a-f]+)" d="([^"]+)"/g)]
      .map(([,paint,d]) => [paint,d]).filter(([paint]) => paint !== '#ffdc8a');
    assert.equal(paths.length,5);
    assert.equal(createHash('sha256').update(JSON.stringify(paths)).digest('hex'), '830a90d8076b324122365f0b1d5f1ae2f61d6627ffc1b4e9701ce6af488ebe23');
    assert.match(page, /@media\(prefers-reduced-motion:reduce\)\{\[data-mouse\] \*[^}]+animation:none!important/);
    assert.doesNotMatch(page, /data:image\/(?:png|webp|gif)|<script[^>]+\bsrc\s*=|@import\b/);
    if (name === 'parallel') {
      assert.match(page, /<path fill="#72ebd1"/);
      assert.match(page, /--clock-angle/);
    } else {
      assert.match(page, /id="clue"/);
    }
  });
}
