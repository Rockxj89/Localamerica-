// Builds la.css, the app's look, with Tailwind 3.4.17 (the version the pages used to load and run on every phone).
// Run after changing any class name in index.html, api/, signup.js, place-page.js or bottom-nav.js:
//   cd tests && npm ci && cd .. && node tools/build-css/build.js
// It also stamps the new version into the pages (la.css?v=...). With --check it changes nothing and fails if la.css is out of date.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { execFileSync } = require('child_process');

const ROOT = path.join(__dirname, '..', '..');
const check = process.argv.includes('--check');
const cli = require.resolve('tailwindcss/lib/cli.js', { paths: [path.join(ROOT, 'tests'), ROOT] });
const out = path.join(require('os').tmpdir(), `la-${process.pid}.css`);
execFileSync(process.execPath, [cli, '-c', path.join(__dirname, 'tailwind.config.js'), '-i', path.join(__dirname, 'input.css'), '-o', out, '--minify'], { cwd: ROOT, stdio: ['ignore', 'ignore', 'pipe'] });
const css = fs.readFileSync(out, 'utf8');
fs.unlinkSync(out);
const v = crypto.createHash('sha256').update(css).digest('hex').slice(0, 10);

const pages = ['index.html', 'api/place.js'];
if (check) {
  const ok = fs.readFileSync(path.join(ROOT, 'la.css'), 'utf8') === css && pages.every((f) => fs.readFileSync(path.join(ROOT, f), 'utf8').includes(`/la.css?v=${v}"`));
  if (!ok) { console.error('::error title=Styles::la.css is out of date. Run: node tools/build-css/build.js'); process.exit(1); }
  console.log('la.css is up to date');
} else {
  fs.writeFileSync(path.join(ROOT, 'la.css'), css);
  pages.forEach((f) => {
    const file = path.join(ROOT, f), text = fs.readFileSync(file, 'utf8');
    if (!/\/la\.css\?v=\w+"/.test(text)) throw new Error(f + ' has no la.css link');
    fs.writeFileSync(file, text.replace(/\/la\.css\?v=\w+"/g, `/la.css?v=${v}"`));
  });
  console.log(`la.css built: ${css.length} bytes, version ${v}`);
}
