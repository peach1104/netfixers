// Builds group01.html (the course submission) from about.html.
// The submission is a single file, so links to the game's other pages are
// replaced by links to sections on the same page.
// Usage:  node tools/make-submission.mjs
import { readFile, writeFile } from 'node:fs/promises';

const src = new URL('../about.html', import.meta.url);
const out = new URL('../group01.html', import.meta.url);
let html = await readFile(src, 'utf8');

const navStart = html.indexOf('<div class="nav-links">');
const navEnd = html.indexOf('</div>', navStart) + '</div>'.length;
const sectionNav = `<div class="nav-links">
    <a href="#team">Team</a>
    <a href="#summary">Summary</a>
    <a href="#features">Features</a>
    <a href="#technology">Technology</a>
    <a href="#audience">Audience</a>
    <a href="#visuals">Visuals</a>
  </div>`;
html = html.slice(0, navStart) + sectionNav + html.slice(navEnd);
html = html.replace('<a class="brand" href="index.html">', '<a class="brand" href="#main">');

// The logo is hosted in the repo; the submission must use a public link to it.
const LOGO_URL = 'https://raw.githubusercontent.com/peach1104/netfixers/main/assets/logo.png';
html = html.replace('src="assets/logo.png"', `src="${LOGO_URL}"`);

const left = [...html.matchAll(/href="(?!#|https?:)[^"]+"/g)].map((m) => m[0]);
if (left.length) console.warn('Warning: links to other files remain:', left);

const brackets = html.match(/\[[^\]<='"]{3,}\]/g) || [];
await writeFile(out, html);
console.log(`Wrote group01.html`);
if (brackets.length) {
  console.log(`\n${brackets.length} [bracketed] placeholders still to fill before submitting:`);
  for (const b of new Set(brackets)) console.log('  ' + b);
}
