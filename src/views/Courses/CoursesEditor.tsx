'use client'

import React, { useMemo, useState } from 'react'
import { Banner, Button, ReactSelect, useConfig } from '@payloadcms/ui'
import { useRouter } from 'next/navigation'
import { formatAdminURL } from 'payload/shared'
import { useAdminText } from '@/components/useAdminText'
import { WEEKDAYS, type WeekdayCode } from '@/lib/occurrences/types'
import type { CourseLocation, CourseRow } from '@/lib/courses/types'
import { CourseLocationInput } from './CourseLocationInput'
import './Courses.scss'

type OrganizationOption = { id: string; name: string }

type Props = {
  organizationId: string
  organizations: OrganizationOption[]
  showOrganizationSelector: boolean
  danceOptions: { label: string; value: string }[]
  defaultLocation: CourseLocation | null
  initialRows: CourseRow[]
}

const WEEKDAY_LABELS: Record<WeekdayCode, { de: string; en: string }> = {
  MO: { de: 'Montag', en: 'Monday' },
  TU: { de: 'Dienstag', en: 'Tuesday' },
  WE: { de: 'Mittwoch', en: 'Wednesday' },
  TH: { de: 'Donnerstag', en: 'Thursday' },
  FR: { de: 'Freitag', en: 'Friday' },
  SA: { de: 'Samstag', en: 'Saturday' },
  SU: { de: 'Sonntag', en: 'Sunday' },
}

const cloneRows = (rows: CourseRow[]): CourseRow[] =>
  rows.map((row) => ({
    ...row,
    danceStyleIds: [...row.danceStyleIds],
    location: row.location ? { ...row.location } : null,
  }))

export const CoursesEditor: React.FC<Props> = ({
  organizationId,
  organizations,
  showOrganizationSelector,
  danceOptions,
  defaultLocation,
  initialRows,
}) => {
  const t = useAdminText()
  const router = useRouter()
  const { config } = useConfig()
  const [rows, setRows] = useState<CourseRow[]>(() => cloneRows(initialRows))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<null | string>(null)
  const [success, setSuccess] = useState<null | string>(null)

  const optionByValue = useMemo(
    () => new Map(danceOptions.map((option) => [option.value, option])),
    [danceOptions],
  )

  const updateRow = (weekday: WeekdayCode, changes: Partial<CourseRow>) => {
    setSuccess(null)
    setRows((current) =>
      current.map((row) => (row.weekday === weekday ? { ...row, ...changes } : row)),
    )
  }

  const changeOrganization = (nextId: string) => {
    if (!nextId || nextId === organizationId) return
    const url = formatAdminURL({
      adminRoute: config.routes.admin,
      path: '/courses',
      serverURL: config.serverURL,
    })
    window.location.href = `${url}?organization=${encodeURIComponent(nextId)}`
  }

  const save = async () => {
    setSaving(true)
    setError(null)
    setSuccess(null)
    try {
      const endpoint = formatAdminURL({
        apiRoute: config.routes.api,
        path: '/courses',
        relative: true,
        serverURL: config.serverURL,
      })
      const response = await fetch(endpoint, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ organizationId, rows }),
      })
      const result = await response.json().catch(() => ({}))
      if (!response.ok) {
        setError(result.error || t('Speichern fehlgeschlagen.', 'Saving failed.'))
        return
      }
      if (Array.isArray(result.rows)) setRows(cloneRows(result.rows))
      setSuccess(t('Kurse gespeichert.', 'Courses saved.'))
      router.refresh()
    } catch (saveError) {
      console.error('Saving courses failed', saveError)
      setError(t('Speichern fehlgeschlagen.', 'Saving failed.'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="courses-editor">
      <header className="courses-editor__header">
        <div>
          <h1 className="courses-editor__title">{t('Kurse', 'Courses')}</h1>
          <p className="courses-editor__subtitle">
            {t(
              'Wöchentlicher Kursplan deiner Organisation. Leere Zeilen werden nicht gespeichert.',
              "Your organization's weekly course schedule. Empty rows are not saved.",
            )}
          </p>
        </div>
        {showOrganizationSelector && (
          <label className="courses-editor__organization">
            <span>{t('Organisation', 'Organization')}</span>
            <select
              value={organizationId}
              onChange={(event) => changeOrganization(event.target.value)}
            >
              {organizations.map((organization) => (
                <option key={organization.id} value={organization.id}>
                  {organization.name}
                </option>
              ))}
            </select>
          </label>
        )}
      </header>

      {error && (
        <Banner type="error" className="courses-editor__banner">
          {error}
        </Banner>
      )}
      {success && (
        <Banner type="success" className="courses-editor__banner">
          {success}
        </Banner>
      )}

      <div className="courses-table-wrap">
        <table className="courses-table">
          <thead>
            <tr>
              <th className="courses-table__day-col">{t('Wochentag', 'Weekday')}</th>
              <th>{t('Tanzstile', 'Dance styles')}</th>
              <th className="courses-table__location-col">{t('Ort', 'Location')}</th>
              <th className="courses-table__note-col">{t('Notiz', 'Note')}</th>
            </tr>
          </thead>
          <tbody>
            {WEEKDAYS.map((weekday) => {
              const row = rows.find((entry) => entry.weekday === weekday) ?? {
                weekday,
                danceStyleIds: [],
                location: null,
                note: '',
              }
              const selectedOptions = row.danceStyleIds
                .map((id) => optionByValue.get(id))
                .filter((option): option is { label: string; value: string } => Boolean(option))
              return (
                <tr key={weekday}>
                  <th scope="row" className="courses-table__day">
                    {t(WEEKDAY_LABELS[weekday].de, WEEKDAY_LABELS[weekday].en)}
                  </th>
                  <td>
                    <div className="courses-table__select">
                      <ReactSelect
                        isMulti
                        options={danceOptions}
                        value={selectedOptions}
                        placeholder={t('Tanzstile auswählen', 'Select dance styles')}
                        onChange={(options) => {
                          const list = Array.isArray(options) ? options : options ? [options] : []
                          updateRow(weekday, {
                            danceStyleIds: [
                              ...new Set(
                                list
                                  .map((option) => String((option as { value?: unknown })?.value ?? ''))
                                  .filter(Boolean),
                              ),
                            ],
                          })
                        }}
                      />
                    </div>
                  </td>
                  <td>
                    <CourseLocationInput
                      value={row.location}
                      defaultLocation={defaultLocation}
                      onChange={(location) => updateRow(weekday, { location })}
                    />
                  </td>
                  <td>
                    <textarea
                      className="courses-table__note"
                      rows={3}
                      maxLength={2000}
                      value={row.note}
                      placeholder={t('Optional – erscheint als Beschreibung', 'Optional – used as description')}
                      onChange={(event) => updateRow(weekday, { note: event.target.value })}
                    />
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      <footer className="courses-editor__footer">
        <p className="courses-editor__hint">
          {t(
            'Jede ausgefüllte Zeile wird als ganztägige, wöchentliche Veranstaltung mit der gewählten Tanzart gespeichert.',
            'Each filled row is stored as an all-day weekly event with the selected dance styles.',
          )}
        </p>
        <Button
          type="button"
          buttonStyle="primary"
          disabled={saving}
          onClick={() => void save()}
        >
          {saving ? t('Speichern …', 'Saving …') : t('Speichern', 'Save')}
        </Button>
      </footer>
    </div>
  )
}

export default CoursesEditor
