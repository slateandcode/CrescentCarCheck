'use client'

import { useEffect, useRef, useState } from 'react'
import { X } from 'lucide-react'
import type { TermsLang } from '@/lib/terms'
import { TermsBody, TermsLangs } from './TermsText'

/** The full terms in a window on top of the payment page. */
export default function TermsDialog({ onClose }: { onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const box = useRef<HTMLDivElement>(null)
  const [lang, setLang] = useState<TermsLang>('en')
  useEffect(() => {
    const d = ref.current
    if (d && !d.open) d.showModal()
  }, [])
  return (
    <dialog ref={ref} className="terms-window" aria-labelledby="terms-window-title" onClose={onClose} onClick={(e) => e.target === ref.current && ref.current.close()}>
      <div className="terms-window__head">
        <h2 id="terms-window-title">Terms and Conditions</h2>
        <button type="button" aria-label="Close" onClick={() => ref.current?.close()}>
          <X aria-hidden />
        </button>
      </div>
      <div className="terms-window__langs">
        <TermsLangs
          lang={lang}
          onChange={(l) => {
            setLang(l)
            box.current?.scrollTo(0, 0)
          }}
        />
      </div>
      <div ref={box} className="terms-window__text" tabIndex={0} role="region" aria-label="Terms and Conditions">
        <TermsBody lang={lang} heading="h3" />
      </div>
    </dialog>
  )
}
