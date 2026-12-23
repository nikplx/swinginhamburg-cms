'use client'

import React from 'react'
import { SelectField } from '@payloadcms/ui'
import type { SelectFieldClientComponent } from 'payload'

/**
 * The Events collection normally only edits regular events. Courses are managed
 * through the dedicated Courses view, so the `class` option is hidden here even
 * though it stays part of the stored schema/validation.
 */
export const EventTypeField: SelectFieldClientComponent = (props) => {
  const options = (props.field.options ?? []).filter((option) => {
    const value = typeof option === 'string' ? option : option.value
    return value !== 'class'
  })

  return <SelectField {...props} field={{ ...props.field, options }} />
}

export default EventTypeField
