#!/usr/bin/env node
// Imports the client's static HTML site (the zip Ronnie sends) into public/ and
// adapts it to live at the site root alongside the Next.js app.
//
//   node scripts/import-static-site.mjs [path/to/extracted-zip]   (default: crescent-site-updated)
//
// What it does, every run (safe to re-run on each new zip):
//   1. Removes the pages/assets the previous import wrote (static-site/pages.json).
//   2. Copies assets/ to public/assets/ (skips _-prefixed leftovers, __MACOSX, .DS_Store).
//   3. Copies each page to public/<page>/index.html, rewriting:
//        - canonical/og URLs from /book-inspection/... to the root domain
//        - internal links and asset paths to absolute (/pricing/, /assets/...),
//          with trailing slashes to match how Netlify serves the folders
//        - adds an "About Us" link (/about/) to the desktop nav and mobile menu
//        - removes the hard-coded GTM container tag (Netlify injects the real one)
//        - stamps each CSS/JS link with ?v=<content hash> so updates aren't served stale
//   4. Builds public/about/index.html inside the client's page shell (SHELL_PAGE):
//      his header, menu, footer, dialogs and scripts, with static-site/about.main.html
//      as the content, his "Brands we inspect" and final call-to-action sections
//      lifted from the home page, and static-site/about.css for the About-only blocks.
//   5. Adds brand-logo alt text and structured data to every page (static-site/seo.mjs).
//   6. Writes static-site/pages.json, which next.config.ts reads to route
//      /<page> to public/<page>/index.html.

import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { addSeo } from '../static-site/seo.mjs'

const ROOT = path.resolve(import.meta.dirname, '..')
const SRC = path.resolve(ROOT, process.argv[2] || 'crescent-site-updated')
const PUBLIC = path.join(ROOT, 'public')
const EXTRAS = path.join(ROOT, 'static-site')
const MANIFEST = path.join(EXTRAS, 'pages.json')
const DOMAIN = 'https://crescentcarcheck.com'
// Google Tag Manager: the agency's container (GTM-P6FFFH9H) is added to every
// static page by Netlify's snippet injection (site settings, outside this repo).
// The client's zips also hard-code a container (GTM-MBRLTHV, from another
// project), so the import strips that <script> tag; loading a container here
// too would double-count. The inline dataLayer / gtm.js-event setup is kept.
const GTM_NETLIFY_ID = 'GTM-P6FFFH9H'

const fail = (msg) => {
  console.error(`\n✗ ${msg}\n`)
  process.exit(1)
}

if (!fs.existsSync(path.join(SRC, 'index.html'))) fail(`No index.html in ${SRC}`)
if (!fs.existsSync(path.join(SRC, 'assets'))) fail(`No assets/ folder in ${SRC}`)

// ---- pages in the zip -------------------------------------------------------
const pages = fs
  .readdirSync(SRC, { withFileTypes: true })
  .filter((d) => d.isDirectory() && fs.existsSync(path.join(SRC, d.name, 'index.html')))
  .map((d) => d.name)
  .sort()
if (pages.includes('about')) fail('The zip now has its own about/ page, which would clash with ours (static-site/about.main.html). Decide which to keep first.')
const SHELL_PAGE = 'how-it-works'
if (!pages.includes(SHELL_PAGE)) fail(`Shell page ${SHELL_PAGE}/ is missing from the zip; pick another subpage for SHELL_PAGE.`)
const allPages = [...pages, 'about']

// ---- 1. clean the previous import --------------------------------------------
const previous = fs.existsSync(MANIFEST) ? JSON.parse(fs.readFileSync(MANIFEST, 'utf8')).pages : []
for (const p of new Set([...previous, ...allPages])) {
  fs.rmSync(path.join(PUBLIC, p), { recursive: true, force: true })
}
fs.rmSync(path.join(PUBLIC, 'assets'), { recursive: true, force: true })
fs.rmSync(path.join(PUBLIC, 'index.html'), { force: true })

// ---- 2. assets ---------------------------------------------------------------
const skip = (name) => name.startsWith('_') || name === '__MACOSX' || name === '.DS_Store'
fs.cpSync(path.join(SRC, 'assets'), path.join(PUBLIC, 'assets'), {
  recursive: true,
  filter: (src) => !skip(path.basename(src)),
})
const configJs = path.join(PUBLIC, 'assets', 'js', 'config.js')
if (fs.existsSync(configJs)) {
  const cfg = fs.readFileSync(configJs, 'utf8')
  if (/gtmId:\s*'GTM-/.test(cfg)) fail('config.js sets gtmId; that would load a second GTM container. Empty it.')
  fs.writeFileSync(
    configJs,
    cfg.replace(
      /\/\/ Google Tag Manager is loaded[^\n]*/,
      `// Google Tag Manager (${GTM_NETLIFY_ID}) is added to every page by Netlify snippet injection.`,
    ),
  )
}

fs.copyFileSync(path.join(EXTRAS, 'about.css'), path.join(PUBLIC, 'assets', 'css', 'about.css'))

// ---- 3. pages ----------------------------------------------------------------
const pageAlt = allPages.join('|')

function mustReplace(html, pattern, replacement, what, file) {
  if (!pattern.test(html)) fail(`${file}: couldn't find ${what}. The client's markup changed; update the script.`)
  pattern.lastIndex = 0
  return html.replace(pattern, replacement)
}

function transform(html, file) {
  // canonical / og URLs: /book-inspection/x/ -> /x, /book-inspection -> /
  html = html
    .replaceAll(`${DOMAIN}/book-inspection/assets/`, `${DOMAIN}/assets/`)
    .replace(new RegExp(`${DOMAIN}/book-inspection/(${pageAlt})/`, 'g'), `${DOMAIN}/$1/`)
    .replaceAll(`${DOMAIN}/book-inspection"`, `${DOMAIN}/"`)
  if (html.includes('/book-inspection')) fail(`${file}: still references /book-inspection after rewriting.`)

  // Tag Manager: drop the hard-coded container; Netlify injects GTM_NETLIFY_ID
  html = mustReplace(
    html,
    /\n[ \t]*<script\s+async\s+src="https:\/\/www\.googletagmanager\.com\/gtm\.js\?id=GTM-[A-Z0-9]+"\s*><\/script>/,
    '',
    'the Google Tag Manager container <script> tag',
    file,
  )
  html = html.replace(
    '<!-- Google Tag Manager -->',
    `<!-- Google Tag Manager: dataLayer setup only. The container (${GTM_NETLIFY_ID}) is injected by Netlify; don't load one here. -->`,
  )
  if (/googletagmanager\.com\/gtm\.js|GTM-[A-Z0-9]{4,}/.test(html.replace(GTM_NETLIFY_ID, ''))) {
    fail(`${file}: still loads or names a GTM container after stripping it.`)
  }

  // asset paths -> absolute
  html = html.replace(/(href|src)="(?:\.\.\/)?assets\//g, '$1="/assets/')
  // internal page links -> absolute WITH trailing slash: Netlify serves public/<page>/index.html
  // at /<page>/ and 301s /<page> to it, so slashed links avoid a redirect hop on every click
  html = html.replace(new RegExp(`href="(?:\\.\\./)?(${pageAlt})/"`, 'g'), 'href="/$1/"')
  html = html.replace(/href="\.\.\/"/g, 'href="/"')

  // About link: desktop nav and mobile menu
  html = mustReplace(
    html,
    /(<nav class="top__nav"[\s\S]*?)(\n\s*<\/nav>)/,
    `$1\n          <a href="/about/">About Us</a>$2`,
    'the desktop nav (nav.top__nav)',
    file,
  )
  html = mustReplace(
    html,
    /(<nav class="menu__nav"[\s\S]*?)(\n\s*<\/nav>)/,
    `$1\n        <a href="/about/"\n          ><svg class="i"><use href="#i-shield" /></svg>About Us<svg class="i">\n            <use href="#i-chev-r" /></svg\n        ></a>$2`,
    'the mobile menu (nav.menu__nav)',
    file,
  )
  return html
}

// Cache busting: every /assets/*.css|js link gets ?v=<hash of the file>, replacing the
// client's hand-set ?v= stamps. A changed file gets a new URL on every page at once,
// so nobody keeps a stale copy; an unchanged file keeps its URL and stays cached.
const fingerprints = new Map()
function fingerprint(asset) {
  if (!fingerprints.has(asset)) {
    const file = path.join(PUBLIC, asset)
    if (!fs.existsSync(file)) fail(`A page links /${asset}, which isn't in the zip's assets.`)
    fingerprints.set(asset, crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex').slice(0, 10))
  }
  return fingerprints.get(asset)
}

const write = (rel, html) => {
  html = html.replace(
    /(["'])\/(assets\/(?:css|js)\/[\w.-]+\.(?:css|js))(?:\?v=[^"']*)?\1/g,
    (_, q, asset) => `${q}/${asset}?v=${fingerprint(asset)}${q}`,
  )
  const out = path.join(PUBLIC, rel)
  fs.mkdirSync(path.dirname(out), { recursive: true })
  fs.writeFileSync(out, html)
}

const home = transform(fs.readFileSync(path.join(SRC, 'index.html'), 'utf8'), 'index.html')
write('index.html', addSeo(home, '', fail))
for (const p of pages) {
  const html = transform(fs.readFileSync(path.join(SRC, p, 'index.html'), 'utf8'), `${p}/index.html`)
  write(`${p}/index.html`, addSeo(html, p, fail))
}

// ---- 4. about page -----------------------------------------------------------
let about = transform(fs.readFileSync(path.join(SRC, SHELL_PAGE, 'index.html'), 'utf8'), `${SHELL_PAGE} (about shell)`)
const aboutTitle = 'About Us: Independent Car Inspectors Across the UAE | Crescent Car Check'
const aboutDesc =
  'Crescent Car Check is an independent pre-purchase car inspection service across all 7 emirates. Meet our inspectors, our values and why we started.'
about = mustReplace(about, /<title>[\s\S]*?<\/title>/, `<title>${aboutTitle}</title>`, '<title>', 'about')
about = mustReplace(about, /(<meta\s+name="description"\s+content=")[^"]*(")/, `$1${aboutDesc}$2`, 'meta description', 'about')
about = mustReplace(about, /(<meta\s+property="og:title"\s+content=")[^"]*(")/, `$1${aboutTitle}$2`, 'og:title', 'about')
about = mustReplace(about, /(<meta\s+property="og:description"\s+content=")[^"]*(")/, `$1${aboutDesc}$2`, 'og:description', 'about')
about = about.replaceAll(`${DOMAIN}/${SHELL_PAGE}/`, `${DOMAIN}/about/`)
about = about.replace(/ class="is-active" aria-current="page"/g, '')
about = about.replace(/<a href="\/about\/"/g, '<a href="/about/" class="is-active" aria-current="page"')
about = mustReplace(
  about,
  /(<link rel="stylesheet" href="\/assets\/css\/style\.css[^"]*" \/>)/,
  '$1\n    <link rel="stylesheet" href="/assets/css/about.css" />',
  'the style.css <link>',
  'about',
)
const brands = home.match(/\n\s*<!-- \d+\. BRANDS WE INSPECT -->[\s\S]*?<section\s+class="sec paper brands"[\s\S]*?<\/section>/)
if (!brands) fail('index.html: couldn\'t find the "Brands we inspect" section to reuse on About.')
const final = home.match(/<section class="final">[\s\S]*?<\/section>/)
if (!final) fail('index.html: couldn\'t find the final call-to-action section to reuse on About.')
const aboutMain = fs
  .readFileSync(path.join(EXTRAS, 'about.main.html'), 'utf8')
  .replace('<!-- BRANDS -->', brands[0].trim())
  .replace('<!-- FINAL -->', final[0])
about = mustReplace(about, /    <main id="top">[\s\S]*?<\/main>\n?/, aboutMain, '<main id="top">', 'about')
if (about.includes('<!-- BRANDS -->') || about.includes('<!-- FINAL -->')) fail('about: a placeholder was not filled.')
write('about/index.html', addSeo(about, 'about', fail))

// ---- 6. manifest -------------------------------------------------------------
fs.writeFileSync(MANIFEST, JSON.stringify({ source: path.relative(ROOT, SRC), pages: allPages }, null, 2) + '\n')

console.log(`✓ Imported ${pages.length + 1} client pages + about into public/`)
console.log(`  routes: / ${allPages.map((p) => '/' + p).join(' ')}`)
