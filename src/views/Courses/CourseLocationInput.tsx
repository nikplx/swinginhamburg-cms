'use client'

import React, { useState, type KeyboardEvent } from 'react'
import { FieldDescription, SearchIcon, useTranslation } from '@payloadcms/ui'
import { formatAddress, partsFromNominatim, venueNameFromNominatim, type NominatimResult } from '@/lib/location'
import type { CourseLocation } from '@/lib/courses/types'
import { useAdminText } from '@/components/useAdminText'

type Props = {
  value: CourseLocation | null
  defaultLocation: CourseLocation | null
  onChange: (next: CourseLocation | null) => void
}

const locationLabel = (location: CourseLocation | null): string => {
  if (!location) return ''
  if (location.address) return location.address
  if (location.name) return location.name
  return formatAddress(location)
}

/**
 * Compact Nominatim picker for a single course row. Selecting a result stores
 * a location override; clearing it falls back to the organization's default
 * location (indicated by the "Standard" badge).
 */
export const CourseLocationInput: React.FC<Props> = ({ value, defaultLocation, onChange }) => {
  const t = useAdminText()
  const { i18n } = useTranslation()
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<NominatimResult[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<null | string>(null)

  const runSearch = async () => {
    if (loading || query.trim().length < 4) return
    setLoading(true)
    setError(null)
    try {
      const response = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&addressdetails=1&limit=7&accept-language=${
          i18n?.language === 'en' ? 'en' : 'de'
        }&q=${encodeURIComponent(query)}`,
      )
      setResults(await response.json())
    } catch (searchError) {
      console.error('Geocoding failed', searchError)
      setError(
        t('Adresssuche fehlgeschlagen. Bitte erneut versuchen.', 'Address search failed. Please try again.'),
      )
    } finally {
      setLoading(false)
    }
  }

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== 'Enter') return
    event.preventDefault()
    void runSearch()
  }

  const select = (result: NominatimResult) => {
    const parts = partsFromNominatim(result)
    const suggestedName = venueNameFromNominatim(result)
    onChange({
      ...parts,
      name: suggestedName ?? null,
      address: formatAddress(parts) || result.display_name,
      lat: Number(result.lat),
      lng: Number(result.lon),
    })
    setResults([])
    setQuery('')
    setOpen(false)
  }

  const effective = value ?? defaultLocation
  const effectiveLabel = locationLabel(effective)
  const isDefault = !value && Boolean(defaultLocation)

  return (
    <div className="course-location">
      <div className="course-location__current">
        {effectiveLabel ? (
          <span className="course-location__label">{effectiveLabel}</span>
        ) : (
          <span className="course-location__empty">{t('Kein Ort', 'No location')}</span>
        )}
        {isDefault && (
          <span className="course-location__badge">{t('Standard', 'Default')}</span>
        )}
      </div>

      <div className="course-location__actions">
        <button
          type="button"
          className="courses-link-button"
          onClick={() => setOpen((current) => !current)}
        >
          {value ? t('Ort ändern', 'Change location') : t('Anderen Ort wählen', 'Choose another location')}
        </button>
        {value && (
          <button
            type="button"
            className="courses-link-button"
            onClick={() => onChange(null)}
          >
            {t('Standardort verwenden', 'Use default location')}
          </button>
        )}
      </div>

      {open && (
        <div className="course-location__search-wrap">
          <div className="course-location__search">
            <input
              className="course-location__input"
              type="text"
              value={query}
              placeholder={t('Straße, PLZ Hamburg', 'Street, postal code Hamburg')}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={onKeyDown}
            />
            <button
              type="button"
              className="course-location__search-button"
              aria-label={t('Suchen', 'Search')}
              title={t('Suchen', 'Search')}
              disabled={loading || query.trim().length < 4}
              onClick={() => void runSearch()}
            >
              <SearchIcon />
            </button>
          </div>
          <FieldDescription
            path={`courses.location.${value?.address ?? 'search'}`}
            description={t(
              'Adresse eingeben, suchen und einen Treffer auswählen.',
              'Enter an address, search and pick a result.',
            )}
          />
          {loading && (
            <FieldDescription
              path="courses.location.loading"
              description={t('Suche läuft …', 'Searching …')}
            />
          )}
          {error && <div className="course-location__error">{error}</div>}
          {results.length > 0 && (
            <div className="course-location__results">
              {results.map((result) => (
                <button
                  type="button"
                  className="course-location__result"
                  key={`${result.lat},${result.lon},${result.display_name}`}
                  onClick={() => select(result)}
                >
                  {result.display_name}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}

export default CourseLocationInput
