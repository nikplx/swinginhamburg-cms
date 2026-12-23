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

type Props = {
  organizationId: string
  /** Every organization the user may edit; offered as a dropdown if several. */
  organizations: { id: string; name: string }[]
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
  danceOptions,
  defaultLocation,
  initialRows,
}) => {
  const t = useAdminText()
  const router = useRouter()
  const { config } = useConfig()
  const [rows, setRows] = useState<CourseRow[]>(() => cloneRows(initialRows))
  // Last saved state; only weekdays that differ from it are submitted.
  const [savedRows, setSavedRows] = useState<CourseRow[]>(() => cloneRows(initialRows))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<null | string>(null)
  const [success, setSuccess] = useState<null | string>(null)

  const optionByValue = useMemo(
    () => new Map(danceOptions.map((option) => [option.value, option])),
    [danceOptions],
  )

  const changedRows = rows.filter(
    (row) =>
      JSON.stringify(row) !==
      JSON.stringify(savedRows.find((saved) => saved.weekday === row.weekday)),
  )

  const organizationName = organizations.find(({ id }) => id === organizationId)?.name ?? ''

  const changeOrganization = (nextId: string) => {
    if (
      changedRows.length > 0 &&
      !window.confirm(
        t(
          'Nicht gespeicherte Änderungen verwerfen?',
          'Discard unsaved changes?',
        ),
      )
    ) {
      return
    }
    const url = formatAdminURL({ adminRoute: config.routes.admin, path: '/courses' })
    router.push(`${url}?organization=${encodeURIComponent(nextId)}`)
  }

  const updateRow = (weekday: WeekdayCode, changes: Partial<CourseRow>) => {
    setSuccess(null)
    setRows((current) =>
      current.map((row) => (row.weekday === weekday ? { ...row, ...changes } : row)),
    )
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
        body: JSON.stringify({ organizationId, rows: changedRows }),
      })
      const result = await response.json().catch(() => ({}))
      if (!response.ok) {
        setError(result.error || t('Speichern fehlgeschlagen.', 'Saving failed.'))
        return
      }
      if (Array.isArray(result.rows)) {
        setRows(cloneRows(result.rows))
        setSavedRows(cloneRows(result.rows))
      }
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
              `Wöchentlicher Kursplan von ${organizationName}. Leere Zeilen werden nicht gespeichert.`,
              `Weekly course schedule of ${organizationName}. Empty rows are not saved.`,
            )}
          </p>
        </div>
        {organizations.length > 1 && (
          <label className="courses-editor__organization">
            <span>{t('Organisation', 'Organization')}</span>
            <select
              value={organizationId}
              onChange={(event) => changeOrganization(event.target.value)}
            >
              {organizations.map(({ id, name }) => (
                <option key={id} value={id}>
                  {name}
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
              <th className="courses-table__beginner-col">{t('Anfänger:innen?', 'Beginner?')}</th>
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
                beginner: false,
              }
              const selectedOptions = row.danceStyleIds
                .map((id) => optionByValue.get(id))
                .filter((option): option is { label: string; value: string } => Boolean(option))
              if (row.lockedClasses) {
                return (
                  <tr key={weekday}>
                    <th scope="row" className="courses-table__day">
                      {t(WEEKDAY_LABELS[weekday].de, WEEKDAY_LABELS[weekday].en)}
                    </th>
                    <td colSpan={4}>
                      <strong>{row.lockedClasses.join(', ')}</strong>
                      <p className="courses-table__locked">
                        {t(
                          'Mehrere oder besondere Kurse an diesem Tag lassen sich hier nicht bearbeiten. Sie bleiben unverändert.',
                          'Several or special classes on this day cannot be edited here. They stay unchanged.',
                        )}
                      </p>
                    </td>
                  </tr>
                )
              }
              return (
                <tr key={weekday}>
                  <th scope="row" className="courses-table__day">
                    {t(WEEKDAY_LABELS[weekday].de, WEEKDAY_LABELS[weekday].en)}
                  </th>
                  <td>
                    <span className="courses-table__cell-label">{t('Tanzstile', 'Dance styles')}</span>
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
                    <label className="courses-table__beginner">
                      <input
                        type="checkbox"
                        aria-label={`${t('Anfänger:innen', 'Beginner')} – ${t(WEEKDAY_LABELS[weekday].de, WEEKDAY_LABELS[weekday].en)}`}
                        checked={row.beginner}
                        onChange={(event) => updateRow(weekday, { beginner: event.target.checked })}
                      />
                      <span className="courses-table__cell-label">
                        {t('Anfänger:innen?', 'Beginner?')}
                      </span>
                    </label>
                  </td>
                  <td>
                    <span className="courses-table__cell-label">{t('Ort', 'Location')}</span>
                    <CourseLocationInput
                      value={row.location}
                      defaultLocation={defaultLocation}
                      onChange={(location) => updateRow(weekday, { location })}
                    />
                  </td>
                  <td>
                    <span className="courses-table__cell-label">{t('Notiz', 'Note')}</span>
                    <textarea
                      aria-label={`${t('Notiz', 'Note')} – ${t(WEEKDAY_LABELS[weekday].de, WEEKDAY_LABELS[weekday].en)}`}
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
            'Neue Zeilen werden als ganztägige, wöchentliche Veranstaltung gespeichert. Bestehende Kurse behalten ihre Zeiten.',
            'New rows are stored as all-day weekly events. Existing courses keep their times.',
          )}
        </p>
        <Button
          type="button"
          buttonStyle="primary"
          disabled={saving || changedRows.length === 0}
          onClick={() => void save()}
        >
          {saving ? t('Speichern …', 'Saving …') : t('Speichern', 'Save')}
        </Button>
      </footer>
    </div>
  )
}

export default CoursesEditor
