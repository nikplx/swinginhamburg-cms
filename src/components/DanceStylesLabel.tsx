'use client'

import React from 'react'
import { FieldLabel, useFormFields } from '@payloadcms/ui'
import { CLASS_LIKE_TYPES, type EventType } from '@/lib/occurrences/types'
import { useAdminText } from './useAdminText'

/**
 * The dance-style question changes with the event type:
 * - class-like types: required, "Which dance is taught?"
 * - everything else: optional, "Dance focus (optional)"
 *
 * Implemented as a reactive UI field so it follows the type select without a
 * page reload. The actual required-ness is enforced in the relationship's
 * validate function on the server.
 */
export const DanceStylesLabel: React.FC = () => {
  const type = useFormFields(([fields]) => fields?.type?.value as EventType | undefined)
  const classLike = Boolean(type && CLASS_LIKE_TYPES.includes(type))
  const t = useAdminText()

  // Only show the extra question for class-like events. Other event types keep
  // the plain dance-style selector without an extra label line.
  if (!classLike) return null

  return (
    <div className="field-type">
      <FieldLabel
        label={t('Welcher Tanz wird unterrichtet?', 'Which dance is taught?')}
        path="danceStyles"
        required
      />
    </div>
  )
}

export default DanceStylesLabel
