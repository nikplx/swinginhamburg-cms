'use client'

import React, { useId } from 'react'
import { FieldLabel, useField } from '@payloadcms/ui'
import type { SelectFieldClientComponent } from 'payload'
import { MUSIC_STYLES, type MusicStyle } from '@/lib/occurrences/types'
import { useAdminText } from './useAdminText'
import './MusicStyleField.scss'

const LABELS: Record<MusicStyle, { de: string; en: string }> = {
  slow: { de: 'Langsam', en: 'Slow' },
  mid: { de: 'Mittleres Tempo', en: 'Middle Tempo' },
  fast: { de: 'Schnell', en: 'Fast' },
}

const iconProps = {
  'aria-hidden': true,
  className: 'music-style__icon',
  fill: 'none',
  stroke: 'currentColor',
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  strokeWidth: 1.75,
  viewBox: '0 0 24 24',
} as const

/** Lucide "snail" (ISC). */
const Snail = () => (
  <svg {...iconProps}>
    <path d="M2 13a6 6 0 1 0 12 0 4 4 0 1 0-8 0 2 2 0 0 0 4 0" />
    <circle cx="10" cy="13" r="8" />
    <path d="M2 21h12c4.4 0 8-3.6 8-8V7a2 2 0 1 0-4 0v6" />
    <path d="M18 3 19.1 5.2M22 3 20.9 5.2" />
  </svg>
)

/** Tabler "run" (MIT). */
const Runner = () => (
  <svg {...iconProps}>
    <circle cx="13" cy="4" r="1" />
    <path d="M4 17l5 1 .75-1.5M15 21v-4l-4-3 1-6M7 12V9l5-1 3 3 3 1" />
  </svg>
)

/**
 * Three-step slider from slow (snail) to fast (runner). Built from radio
 * buttons because a native range input cannot represent "not set".
 */
export const MusicStyleField: SelectFieldClientComponent = ({ field, path, readOnly }) => {
  const t = useAdminText()
  const name = useId()
  const { value, setValue, disabled } = useField<MusicStyle | null>({ path: path ?? field.name })
  const locked = Boolean(readOnly || disabled)

  return (
    <div className="field-type music-style">
      <FieldLabel label={field.label} path={path ?? field.name} />
      <div
        aria-label={t('Musikstil', 'Music style')}
        className="music-style__slider"
        role="radiogroup"
      >
        <Snail />
        <div className="music-style__track">
          {MUSIC_STYLES.map((style) => (
            <label key={style} className="music-style__step">
              <input
                type="radio"
                name={name}
                value={style}
                checked={value === style}
                disabled={locked}
                onChange={() => setValue(style)}
              />
              <span>{t(LABELS[style].de, LABELS[style].en)}</span>
            </label>
          ))}
        </div>
        <Runner />
      </div>
      {value && !locked && (
        <button type="button" className="music-style__clear" onClick={() => setValue(null)}>
          {t('Auswahl entfernen', 'Clear selection')}
        </button>
      )}
    </div>
  )
}

export default MusicStyleField
