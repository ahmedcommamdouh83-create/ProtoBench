#!/usr/bin/env node
/* Inlines css + all scripts referenced by index.html into one self-contained HTML file. */
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
let html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
html = html.replace(/<link[^>]+href="([^"]+\.css)"[^>]*>/g, (m, href) => `<style>\n${fs.readFileSync(path.join(ROOT, href), 'utf8')}\n</style>`);
html = html.replace(/<script\s+src="([^"]+)"\s*><\/script>/g, (m, src) => {
  const f = path.join(ROOT, src);
  if (!fs.existsSync(f)) throw new Error('missing ' + src);
  return `<script>/* ${src} */\n${fs.readFileSync(f, 'utf8').replace(/<\/script/gi, '<\\/script')}\n</script>`;
});
fs.mkdirSync(path.join(ROOT, 'dist'), { recursive: true });
const out = path.join(ROOT, 'dist', 'ProtoBench.html');
fs.writeFileSync(out, html);
console.log(out, (fs.statSync(out).size / 1024).toFixed(0) + ' KB', 'remaining external refs:', (html.match(/src="|href="[^#]/g) || []).length);
