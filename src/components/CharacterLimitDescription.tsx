'use client'

import type { FieldDescriptionClientProps } from 'payload'
import { FieldDescription, useField } from '@payloadcms/ui'
import { useAdminText } from './useAdminText'
import './CharacterLimitDescription.scss'

/**
 * Standard field description plus a live character counter for fields with a
 * `maxLength` (used by the two event description textareas).
 */
export default function CharacterLimitDescription({
  description,
  field,
  path,
}: FieldDescriptionClientProps) {
  const { value } = useField<string>({ path })
  const t = useAdminText()
  const maxLength = (field as { maxLength?: number }).maxLength

  if (!maxLength) {
    return description ? <FieldDescription description={description} path={path} /> : null
  }

  const count = typeof value === 'string' ? value.length : 0
  const over = count > maxLength

  return (
    <div className="character-limit-description">
      {description ? <FieldDescription description={description} path={path} /> : null}
      <span
        className={`character-limit-description__count${over ? ' is-over' : ''}`}
        aria-live="polite"
      >
        {t(`${count} / ${maxLength} Zeichen`, `${count} / ${maxLength} characters`)}
      </span>
    </div>
  )
}
