'use client'

import { useState } from 'react'
import { TERMS, type TermsLang } from '@/lib/terms'

/** English / Hindi / Arabic buttons. */
export function TermsLangs({ lang, onChange }: { lang: TermsLang; onChange: (lang: TermsLang) => void }) {
  return (
    <div className="terms-langs" role="group" aria-label="Language">
      {TERMS.map((t) => (
        <button key={t.lang} type="button" lang={t.htmlLang} aria-pressed={t.lang === lang} onClick={() => onChange(t.lang)}>
          {t.label}
        </button>
      ))}
    </div>
  )
}

/** The text in one language. All three are in the page, so the choice needs no loading. */
export function TermsBody({ lang, heading: H }: { lang: TermsLang; heading: 'h2' | 'h3' }) {
  return (
    <>
      {TERMS.map((t) => (
        <div key={t.lang} className="terms-text" lang={t.htmlLang} dir={t.lang === 'ar' ? 'rtl' : undefined} hidden={t.lang !== lang}>
          <p className="terms-text__date">{t.updated}</p>
          {t.sections.map((s) => (
            <section key={s.title}>
              <H>{s.title}</H>
              {s.text.map((p) => (
                <p key={p}>{p}</p>
              ))}
            </section>
          ))}
        </div>
      ))}
    </>
  )
}

/** The /terms page: buttons above the text. */
export function TermsReader() {
  const [lang, setLang] = useState<TermsLang>('en')
  return (
    <>
      <TermsLangs lang={lang} onChange={setLang} />
      <TermsBody lang={lang} heading="h2" />
    </>
  )
}
