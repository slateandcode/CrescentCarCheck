import sections from './terms.json'

/**
 * The Terms and Conditions: one source for /terms and for the window on the
 * payment page. The wording is the client's (terms.json, December 2026).
 */

/** The day this wording went live, shown in all three languages. */
const UPDATED = '2026-12-23'

export type TermsLang = 'en' | 'hi' | 'ar'

const day = (locale: string) =>
  new Date(`${UPDATED}T12:00:00Z`).toLocaleDateString(locale, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })

export const TERMS: { lang: TermsLang; label: string; htmlLang: string; updated: string; sections: { title: string; text: string[] }[] }[] = [
  { lang: 'en', label: 'English', htmlLang: 'en', updated: `Last updated ${day('en-GB')}`, sections: sections.en },
  { lang: 'hi', label: 'Hindi', htmlLang: 'hi-Latn', updated: `Aakhri update: ${day('en-GB')}`, sections: sections.hi },
  { lang: 'ar', label: 'العربية', htmlLang: 'ar', updated: `آخر تحديث: ${day('ar-AE-u-nu-latn')}`, sections: sections.ar },
]
