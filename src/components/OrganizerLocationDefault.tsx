'use client'

import { useEffect, useRef } from 'react'
import { useConfig, useDocumentInfo, useForm, useFormFields } from '@payloadcms/ui'
import { formatAdminURL } from 'payload/shared'

const KEYS = [
  'name',
  'street',
  'houseNumber',
  'postcode',
  'district',
  'city',
  'address',
  'lat',
  'lng',
  'directionsNote',
] as const

type Values = Partial<Record<(typeof KEYS)[number], unknown>>

const isEmpty = (value: unknown) => value === null || value === undefined || value === ''
const sameValues = (left: Values, right: Values) =>
  KEYS.every((key) => (isEmpty(left[key]) ? isEmpty(right[key]) : left[key] === right[key]))

/**
 * Fills the location of a new event with the default location of its organizer
 * while there is exactly one. Follows a changed organizer as long as nobody
 * edited the location. `prepareEvent` does the same for events created through
 * the API. Renders nothing.
 */
export const OrganizerLocationDefault: React.FC = () => {
  const { id } = useDocumentInfo()
  const { config } = useConfig()
  const { dispatchFields, getDataByPath } = useForm()
  const prefilled = useRef<Values>({})

  const organizerId = useFormFields(([fields]) => {
    const value = fields?.organizers?.value
    return Array.isArray(value) && value.length === 1 ? String(value[0]) : null
  })

  useEffect(() => {
    if (id || !organizerId) return

    const controller = new AbortController()
    const prefill = async () => {
      const url = formatAdminURL({
        apiRoute: config.routes.api,
        path: `/organizations/${encodeURIComponent(organizerId)}`,
        serverURL: config.serverURL,
      })
      const response = await fetch(`${url}?depth=0`, {
        credentials: 'include',
        signal: controller.signal,
      })
      if (!response.ok) return
      const defaults: Values = (await response.json()).defaultLocation ?? {}
      if (controller.signal.aborted) return

      const current = getDataByPath<Values>('location') ?? {}
      if (!sameValues(current, {}) && !sameValues(current, prefilled.current)) return

      for (const key of KEYS) {
        dispatchFields({ type: 'UPDATE', path: `location.${key}`, value: defaults[key] ?? null })
      }
      prefilled.current = defaults
    }

    prefill().catch((error) => {
      // The server fills an empty location on save, so this is not critical.
      if (!controller.signal.aborted) console.error('Location prefill failed', error)
    })
    return () => controller.abort()
  }, [config, dispatchFields, getDataByPath, id, organizerId])

  return null
}

export default OrganizerLocationDefault
