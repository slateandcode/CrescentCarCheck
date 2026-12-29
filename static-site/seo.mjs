// SEO extras added to the client's static pages by scripts/import-static-site.mjs:
// alt text on the brand logos, and structured data (JSON-LD). Nothing visible changes.
// Prices and FAQs are read from the page itself, so the markup always matches it.

const DOMAIN = 'https://crescentcarcheck.com'
const BUSINESS_ID = `${DOMAIN}/#business`
const WEBSITE_ID = `${DOMAIN}/#website`

const PAGE_NAMES = {
  about: 'About Us',
  faq: 'FAQs',
  'how-it-works': 'How It Works',
  pricing: 'Packages & Prices',
  'recently-inspected': 'Recently Inspected',
  reviews: 'Reviews',
  'sample-report': 'Sample Report',
  'what-we-check': 'What We Check',
}
const BRAND_NAMES = {
  bmw: 'BMW',
  'land-rover': 'Land Rover',
  'mercedes-benz': 'Mercedes-Benz',
  'rolls-royce': 'Rolls-Royce',
}

const LD_SCRIPT = /<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/

const titleCase = (slug) => slug.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())

const text = (html) =>
  html
    .replace(/<svg\b[\s\S]*?<\/svg>|<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&apos;|&rsquo;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim()

const script = (nodes) =>
  `<script type="application/ld+json">\n${JSON.stringify(
    { '@context': 'https://schema.org', '@graph': nodes },
    null,
    2,
  ).replace(/</g, '\\u003c')}\n    </script>`

// The logo ticker holds the same list twice so it can loop. Name the logos once;
// the repeat (and purely decorative layers elsewhere) correctly keep alt="".
function nameBrandLogos(html) {
  const seen = new Set()
  return html.replace(/<img\b[^>]*\/img\/brands\/([\w-]+)\.\w+"[^>]*>/g, (tag, slug) => {
    if (seen.has(slug)) return tag
    seen.add(slug)
    return tag.replace('alt=""', `alt="${BRAND_NAMES[slug] ?? titleCase(slug)} logo"`)
  })
}

function faqNode(html, fail) {
  const items = [
    ...html.matchAll(/<details class="q"[^>]*>\s*<summary>([\s\S]*?)<\/summary>([\s\S]*?)<\/details>/g),
  ]
  if (!items.length) fail("faq: couldn't find the questions for the structured data.")
  return {
    '@type': 'FAQPage',
    mainEntity: items.map(([, q, a]) => ({
      '@type': 'Question',
      name: text(q),
      acceptedAnswer: { '@type': 'Answer', text: text(a) },
    })),
  }
}

const packageOffers = (html) =>
  [
    ...html.matchAll(/<h3>([^<]+)<\/h3>\s*<p class="pkg__price">\s*AED\s*([\d,]+)\s*<\/p>/g),
  ].map(([, name, price]) => ({
    '@type': 'Offer',
    name: text(name),
    price: price.replace(/,/g, ''),
    priceCurrency: 'AED',
    url: `${DOMAIN}/pricing/`,
  }))

function serviceNode(html, fail) {
  const offers = packageOffers(html)
  if (!offers.length) fail("pricing: couldn't find the package prices for the structured data.")
  return {
    '@type': 'Service',
    name: 'Pre-Purchase Car Inspection',
    serviceType: 'Pre-purchase car inspection',
    provider: { '@id': BUSINESS_ID, '@type': 'LocalBusiness', name: 'Crescent Car Check' },
    areaServed: { '@type': 'Country', name: 'United Arab Emirates' },
    offers,
  }
}

const breadcrumbNode = (page) => ({
  '@type': 'BreadcrumbList',
  itemListElement: [
    { '@type': 'ListItem', position: 1, name: 'Home', item: `${DOMAIN}/` },
    { '@type': 'ListItem', position: 2, name: PAGE_NAMES[page] ?? titleCase(page), item: `${DOMAIN}/${page}/` },
  ],
})

/** page is the folder name, or '' for the home page. */
export function addSeo(html, page, fail) {
  html = nameBrandLogos(html)

  if (page === '') {
    // Keep the client's own business + FAQ data; give the business an id and add the site name.
    const found = html.match(LD_SCRIPT)
    const graph = found && JSON.parse(found[1])['@graph']
    const business = graph?.find((n) => n['@type'] === 'LocalBusiness')
    if (!business) fail("index.html: couldn't find the LocalBusiness structured data.")
    business['@id'] = BUSINESS_ID
    const prices = packageOffers(html).map((o) => Number(o.price))
    if (!prices.length) fail("index.html: couldn't find the package prices for the structured data.")
    business.priceRange = `AED ${Math.min(...prices)} - AED ${Math.max(...prices)}`
    const website = {
      '@type': 'WebSite',
      '@id': WEBSITE_ID,
      name: business.name,
      url: `${DOMAIN}/`,
      publisher: { '@id': BUSINESS_ID },
    }
    return html.replace(LD_SCRIPT, () => script([website, ...graph]))
  }

  const nodes = [breadcrumbNode(page)]
  if (page === 'pricing') nodes.push(serviceNode(html, fail))
  if (page === 'faq') {
    nodes.push(faqNode(html, fail))
    html = html.replace(LD_SCRIPT, '') // the client's copy lists only some of the questions
  }
  if (LD_SCRIPT.test(html)) fail(`${page}: the client now ships structured data here; merge it in static-site/seo.mjs.`)
  return html.replace('</head>', () => `  ${script(nodes)}\n  </head>`)
}
