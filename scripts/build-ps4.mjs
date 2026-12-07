// Builds ps4.html: the whole game in one file, ES5 JavaScript, no WebGL, no downloads.
//   1. Vite bundles the game with three.js swapped for the software renderer (vite.ps4.config.js)
//   2. Babel lowers it to ES5, noting which core-js polyfills it uses
//   3. those polyfills are bundled in, and the lot lowered again
//   4. terser shrinks it, acorn checks every line parses as ES5
//   5. the stylesheet gets fallbacks for older browsers, and it all goes into one HTML file
import { build } from 'vite';
import { transformAsync } from '@babel/core';
import { minify } from 'terser';
import * as acorn from 'acorn';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(root, 'build-ps4');
const kb = (s) => (Buffer.byteLength(s) / 1024).toFixed(0) + ' KB';
const log = (...a) => console.log('[ps4]', ...a);

// ------------------------------------------------ 1. bundle
await build({ configFile: path.join(root, 'vite.ps4.config.js'), logLevel: 'warn' });
const jsFile = fs.readdirSync(out).find((f) => f.endsWith('.js'));
const cssFile = fs.readdirSync(out).find((f) => f.endsWith('.css'));
let js = fs.readFileSync(path.join(out, jsFile), 'utf8');
let css = cssFile ? fs.readFileSync(path.join(out, cssFile), 'utf8') : '';
log('bundled', kb(js), '+ css', kb(css));

// ------------------------------------------------ 2. down to ES5, noting polyfills
const env = (extra = {}) => ['@babel/preset-env', { targets: 'ie 11', ...extra }];
let r = await transformAsync(js, {
  babelrc: false, configFile: false, sourceType: 'module', compact: false,
  assumptions: { arrayLikeIsIterable: true },
  presets: [env()],
  plugins: [['babel-plugin-polyfill-corejs3', { method: 'usage-global', version: '3.51' }]],
});
js = r.code;
const polys = [];
js = js.replace(/^import\s+["']core-js\/modules\/([\w.-]+?)(?:\.js)?["'];?\s*$/gm, (m, name) => { polys.push(name); return ''; });
log('ES5 pass done;', polys.length, 'polyfills');
if (/^\s*import\s/m.test(js)) throw new Error('unexpected import left after Babel');

// ------------------------------------------------ 3. the polyfills, bundled and lowered on their own
const polyEntry = path.join(out, 'poly-entry.js');
fs.writeFileSync(polyEntry, polys.map((p) => `import 'core-js/modules/${p}.js';`).join('\n') + '\n');
await build({
  configFile: false, logLevel: 'warn', root,
  build: { outDir: path.join(out, 'poly'), emptyOutDir: true, target: 'es2015', minify: false, lib: { entry: polyEntry, name: 'BSPoly', formats: ['iife'], fileName: () => 'poly.js' } },
});
let poly = fs.readFileSync(path.join(out, 'poly', 'poly.js'), 'utf8');
// (core-js is ES5 already; only the bundler's own wrapper needs lowering. typeof is left alone: core-js checks for real symbols itself)
r = await transformAsync(poly, { babelrc: false, configFile: false, sourceType: 'script', compact: false, presets: [env({ exclude: ['transform-typeof-symbol'] })] });
poly = r.code;
log('polyfills', kb(poly));

// ------------------------------------------------ 4. shrink, then check it's all ES5
const all = poly + '\n;\n' + js;
const min = await minify(all, { ecma: 5, safari10: true, compress: { passes: 2, ecma: 5, unsafe_arrows: false }, mangle: { safari10: true }, format: { ecma: 5, ascii_only: true, comments: false } });
let code = min.code;
try { acorn.parse(code, { ecmaVersion: 5, sourceType: 'script' }); }
catch (e) { const at = e.pos || 0; throw new Error('not ES5: ' + e.message + '\n…' + code.slice(Math.max(0, at - 160), at + 80) + '…'); }
log('ES5 check passed;', kb(code));
const banned = ['WebGLRenderingContext', 'getContext("webgl', "getContext('webgl", 'WebAssembly'];
for (const b of banned) if (code.includes(b)) throw new Error('found ' + b + ' in the output');

// ------------------------------------------------ 5. the stylesheet, with fallbacks for older browsers
css = fallbacks(css.replace(/\/\*[\s\S]*?\*\//g, ''));
// signs and posters are painted in the game's font; with no font downloads, a plain one stands in
const indexHtml = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
let html = indexHtml
  .replace(/\s*<!--ps4-redirect-->[\s\S]*?<!--\/ps4-redirect-->/, '')
  .replace(/\s*<link rel="preconnect"[^>]*>/g, '')
  .replace(/\s*<link href="https:\/\/fonts\.googleapis[^>]*>/g, '')
  .replace(/\s*<script type="module"[^>]*><\/script>/, '');
if (/https?:\/\//.test(html.replace(/<meta[^>]*>/g, ''))) throw new Error('an outside link is left in the page');
const safe = (s) => s.replace(/<\/(script)/gi, '<\\/$1').replace(/<!--/g, '<\\!--');
// a plain (ES3) check first: if the browser can't run the game, it says so instead of showing nothing
const early = `<script>
(function(){
  var shown = 0;
  function say(t){ if (shown++) return; var d = document.createElement('div'); d.id = 'ps4err'; d.appendChild(document.createTextNode(t)); (document.body || document.documentElement).appendChild(d); }
  window.onerror = function(m, src, line, col){ say('Sorry, something went wrong starting the game: ' + m + ' (line ' + line + (col ? ':' + col : '') + '). Reloading the page may help.'); };
  var c = document.createElement('canvas');
  if (!(c.getContext && c.getContext('2d'))) say('Sorry, this browser can\\'t draw the game (it has no canvas). Try updating it.');
})();
</script>`;
// (replacements as functions, so '$' in the code is never read as a pattern)
html = html
  .replace('</head>', () => `<style>\n${css}\n</style>\n</head>`)
  .replace('</body>', () => `${early}\n<script>\n${safe(code)}\n</script>\n</body>`)
  .replace('<title>Bright Side Clinic</title>', '<title>Bright Side Clinic</title>\n  <meta name="format-detection" content="telephone=no" />');
if (html.includes('ps4.html')) throw new Error('the console edition would send itself to itself');
// in public/, so the site build publishes it at /ps4.html
fs.writeFileSync(path.join(root, 'public', 'ps4.html'), html);
log('wrote public/ps4.html,', kb(html));

// ------------------------------------------------ CSS fallbacks
function fallbacks(src) {
  // which selectors are flex and which are grid (for 'gap')
  const display = new Map();
  src.replace(/([^{}]+)\{([^{}]*)\}/g, (m, sel, body) => { const d = /(?:^|;)\s*display\s*:\s*(flex|inline-flex|grid|inline-grid)/.exec(body); if (d) for (const s of sel.split(',')) display.set(s.trim(), d[1]); return m; });
  return src.replace(/([^{}]+)\{([^{}]*)\}/g, (m, sel, body) => {
    const selector = sel.trim();
    if (/^(from|to|\d+%)/.test(selector) || selector.startsWith('@')) return sel + '{' + fixDecls(body) + '}';
    let extra = '';
    const gap = /(?:^|;)\s*gap\s*:\s*([^;]+)/.exec(body);
    if (gap) {
      const kinds = selector.split(',').map((s) => display.get(s.trim()) || '');
      const col = /flex-direction\s*:\s*column/.test(body);
      const g = gap[1].trim().split(/\s+/), rowGap = g[0], colGap = g[1] || g[0];
      if (kinds.some((k) => k.includes('flex'))) {
        const list = selector.split(',').map((s) => '.nogap ' + s.trim() + ' > * + *').join(', ');
        extra = '\n' + list + ' { ' + (col ? 'margin-top: ' + rowGap : 'margin-left: ' + colGap) + '; }';
      }
      if (kinds.some((k) => k.includes('grid'))) body = body.replace(/(^|;)(\s*)gap\s*:/, '$1$2grid-gap: ' + gap[1] + ';$2gap:');
    }
    return sel + '{' + fixDecls(body) + '}' + extra;
  });
}
function splitTop(s, ch) { const out = []; let d = 0, q = '', cur = ''; for (const c of s) { if (q) { if (c === q) q = ''; } else if (c === '"' || c === "'") q = c; else if (c === '(') d++; else if (c === ')') d--; else if (c === ch && !d) { out.push(cur); cur = ''; continue; } cur += c; } out.push(cur); return out; }
// replace fn(a, b, ...) with one of its arguments
function swapFn(v, name, pickArg) {
  const re = new RegExp('(^|[^\\w-])' + name + '\\(');
  let m;
  while ((m = re.exec(v))) {
    const start = m.index + m[1].length, open = start + name.length;
    let d = 0, i = open;
    for (; i < v.length; i++) { if (v[i] === '(') d++; else if (v[i] === ')') { d--; if (!d) break; } }
    const args = splitTop(v.slice(open + 1, i), ',').map((a) => a.trim());
    v = v.slice(0, start) + pickArg(args) + v.slice(i + 1);
  }
  return v;
}
function fixDecls(body) {
  const decls = splitTop(body, ';'), outD = [];
  for (const raw of decls) {
    const k = raw.indexOf(':'); if (k < 0) { if (raw.trim()) outD.push(raw); continue; }
    const prop = raw.slice(0, k).trim(), val = raw.slice(k + 1).trim();
    if (prop === 'inset') { const p = val.replace(/\s*!important/, '').split(/\s+/), imp = /!important/.test(val) ? ' !important' : ''; const [t, r = t, b = t, l = r] = p; outD.push(`top: ${t}${imp}`, `right: ${r}${imp}`, `bottom: ${b}${imp}`, `left: ${l}${imp}`); continue; }
    let fb = val;
    fb = fb.replace(/env\([^()]*\)/g, '0px').replace(/(\d)dvh/g, '$1vh').replace(/(\d)svh/g, '$1vh');
    fb = swapFn(fb, 'min', (a) => a[0]); fb = swapFn(fb, 'max', (a) => a[0]); fb = swapFn(fb, 'clamp', (a) => a[1]);
    if (/^(min|max|fit)-content$/.test(val)) fb = '-webkit-' + val;
    if (prop === 'filter' || prop === 'backdrop-filter') outD.push('-webkit-' + prop + ': ' + val);
    if (fb !== val) outD.push(prop + ': ' + fb);
    outD.push(prop + ': ' + val);
  }
  return ' ' + outD.join('; ') + ' ';
}
