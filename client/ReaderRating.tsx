import { useRef, useState } from 'react'
import { useT } from './i18n.js'
import { Rating, Spinner } from './ui.js'

/** Always available while reading; canonical metadata owns the displayed value. */
export function ReaderRating({ value, disabled, onChange }: {
  value: number
  disabled: boolean
  onChange: (value: number) => Promise<void>
}) {
  const t = useT()
  const pending = useRef(false)
  const [saving, setSaving] = useState(false)
  const change = async (next: number) => {
    if (pending.current) return
    pending.current = true
    setSaving(true)
    try { await onChange(next) }
    finally { pending.current = false; setSaving(false) }
  }
  return <div className="pd-reader-rating" aria-busy={saving}>
    <span className="pd-reader-rating-label">{saving ? <Spinner size={12} label={t('common.saving')} /> : t('reader.rating')}</span>
    <Rating value={value} label={t('reader.rating')} disabled={disabled || saving} onChange={(next) => { void change(next) }} />
  </div>
}
