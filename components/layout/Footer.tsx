import Link from 'next/link'

/** The static site's footer, for the pages Next.js renders (styles: app/site.css). */
export function Footer() {
  return (
    <footer className="site-foot">
      <div className="site-wrap site-foot__in">
        {/* eslint-disable-next-line @next/next/no-img-element -- the static site's own small logo file */}
        <img src="/assets/img/logo.webp" width={380} height={97} loading="lazy" alt="Crescent Car Check" />
        <p>
          Independent pre-purchase car inspections, on-site across the UAE.
          <br />
          Driven by trust. Backed by detail.
        </p>
        <p className="site-foot__meta">
          Dubai, UAE. © {new Date().getFullYear()} Crescent Car Check. <Link href="/privacy">Privacy policy</Link> · <Link href="/terms">Terms and Conditions</Link>
        </p>
      </div>
    </footer>
  )
}
