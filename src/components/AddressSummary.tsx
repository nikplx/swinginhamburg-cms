'use client'

import React from 'react'
import { FieldLabel, useFormFields } from '@payloadcms/ui'
import { formatAddress } from '@/lib/location'
import { useAdminText } from './useAdminText'
import './AddressSummary.scss'

type Props = {
  path: string
}

/**
 * Compact, read-only summary of the structured address parts for events.
 * The parts themselves stay in the form state (hidden) so the address search
 * can still write them, but editors see one tidy line instead of five inputs.
 */
export const AddressSummary: React.FC<Props> = ({ path }) => {
  const basePath = path.replace(/\.?addressSummary$/, '')
  const t = useAdminText()

  const street = useFormFields(
    ([fields]) => (fields?.[`${basePath}.street`]?.value as string | undefined) ?? '',
  )
  const houseNumber = useFormFields(
    ([fields]) => (fields?.[`${basePath}.houseNumber`]?.value as string | undefined) ?? '',
  )
  const postcode = useFormFields(
    ([fields]) => (fields?.[`${basePath}.postcode`]?.value as string | undefined) ?? '',
  )
  const city = useFormFields(
    ([fields]) => (fields?.[`${basePath}.city`]?.value as string | undefined) ?? '',
  )
  const district = useFormFields(
    ([fields]) => (fields?.[`${basePath}.district`]?.value as string | undefined) ?? '',
  )
  const fallback = useFormFields(
    ([fields]) => (fields?.[`${basePath}.address`]?.value as string | undefined) ?? '',
  )

  const formatted = formatAddress({ street, houseNumber, postcode, city })
  const address = formatted || fallback
  const districtSuffix = district ? ` · ${district}` : ''

  return (
    <div className="field-type address-summary">
      <FieldLabel label={t('Adresse', 'Address')} path={path} />
      <div
        className={`address-summary__value${address ? '' : ' address-summary__value--empty'}`}
      >
        {address ? `${address}${districtSuffix}` : t('Noch keine Adresse ausgewählt', 'No address selected yet')}
      </div>
    </div>
  )
}

export default AddressSummary
