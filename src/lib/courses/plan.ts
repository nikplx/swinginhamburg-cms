/**
 * Pure mapping between stored `type: class` events and the weekly Courses
 * table. No database access, so the rules protecting existing data are unit
 * tested in `tests/unit/courses.spec.ts`.
 */
import { APIError } from 'payload'
import { formatAddress, hasAddressParts } from '@/lib/location'
import { weekdayCodeForDate } from '@/lib/occurrences/schedule'
import { toLocalDateValue } from '@/lib/occurrences/time'
import { WEEKDAYS, type WeekdayCode } from '@/lib/occurrences/types'
import type { CourseLocation, CourseRow } from './types'

const DESCRIPTION_MAX_LENGTH = 2000

const LOCATION_KEYS = [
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

export const normalizeLocation = (value: unknown): CourseLocation | null => {
  if (!value || typeof value !== 'object') return null
  const source = value as Record<string, unknown>
  const result: CourseLocation = {}
  for (const key of LOCATION_KEYS) {
    const entry = source[key]
    if (entry === undefined || entry === null || entry === '') continue
    if (key === 'lat' || key === 'lng') {
      const number = Number(entry)
      if (Number.isFinite(number)) result[key] = number
    } else {
      result[key] = String(entry)
    }
  }
  if (!result.address && hasAddressParts(result)) {
    result.address = formatAddress(result)
  }
  return Object.keys(result).length ? result : null
}

const locationKey = (location: CourseLocation | null): string => {
  if (!location) return ''
  return [
    location.name,
    location.street,
    location.houseNumber,
    location.postcode,
    location.district,
    location.city,
  ]
    .map((part) => (part ?? '').trim().toLowerCase())
    .join('|')
}

/** Same venue, ignoring coordinates and directions. */
export const locationsEqual = (
  left: CourseLocation | null,
  right: CourseLocation | null,
): boolean => locationKey(left) === locationKey(right) && Boolean(locationKey(left))

const sameLocationValue = (left: CourseLocation | null, right: CourseLocation | null) =>
  LOCATION_KEYS.every((key) => (left?.[key] ?? null) === (right?.[key] ?? null))

/**
 * Every key is written, empty ones as null: Payload fills keys missing from an
 * update with the stored value, which would keep the previous venue's name.
 */
const locationForSave = (location: CourseLocation | null) =>
  Object.fromEntries(LOCATION_KEYS.map((key) => [key, location?.[key] ?? null]))

const relationIDs = (value: unknown): string[] =>
  (Array.isArray(value) ? value : [])
    .map((entry: any) => (entry && typeof entry === 'object' ? entry.id : entry))
    .filter((id) => id !== null && id !== undefined && id !== '')
    .map(String)

const rawID = (id: string | number): number | string => {
  if (typeof id === 'number') return id
  return /^\d+$/.test(id) ? Number(id) : id
}

const scheduleBlock = (event: any): any =>
  Array.isArray(event?.schedule) ? event.schedule[0] : event?.schedule

/** Every weekday an event takes place on, as far as its schedule fixes one. */
const weekdaysForEvent = (event: any): WeekdayCode[] => {
  const block = scheduleBlock(event)
  const ofDate = (value: unknown) => {
    const date = toLocalDateValue(value as any)
    return date ? weekdayCodeForDate(date) : null
  }
  let found: unknown[] = []
  if (block?.blockType === 'recurring') {
    found = block.frequency === 'monthly' ? [block.weekday] : (block.weekdays ?? [])
    if (block.frequency === 'monthly' && block.monthlyMode !== 'nthWeekday') found = []
  } else if (block?.blockType === 'course') {
    found = [block.weekday]
  } else if (block?.blockType === 'once') {
    found = [ofDate(block.date)]
  } else if (block?.blockType === 'dates') {
    found = (block.dates ?? []).map((entry: any) => ofDate(entry?.date))
  }
  return WEEKDAYS.filter((weekday) => found.includes(weekday))
}

/** One table row can stand for this event without hiding part of it. */
const fitsOneRow = (event: any): boolean =>
  weekdaysForEvent(event).length === 1 && scheduleBlock(event)?.frequency !== 'monthly'

/** Finished classes stay stored as history and do not occupy their weekday. */
const hasEnded = (event: any, today: string): boolean => {
  const lastDate = toLocalDateValue(event?.lastDate)
  return Boolean(lastDate && lastDate < today)
}

const groupByWeekday = (events: any[], today: string): Map<WeekdayCode, any[]> => {
  const grouped = new Map<WeekdayCode, any[]>(WEEKDAYS.map((weekday) => [weekday, []]))
  for (const event of events) {
    if (hasEnded(event, today)) continue
    for (const weekday of weekdaysForEvent(event)) grouped.get(weekday)!.push(event)
  }
  return grouped
}

const eventLabel = (event: any): string => {
  const block = scheduleBlock(event)
  const time = block?.startTime ?? block?.dates?.[0]?.startTime
  return time ? `${event.title} (${time})` : String(event.title ?? '')
}

const rowForEvents = (
  weekday: WeekdayCode,
  events: any[],
  defaultLocation: CourseLocation | null,
): CourseRow => {
  if (events.length > 1 || (events.length === 1 && !fitsOneRow(events[0]))) {
    return {
      weekday,
      danceStyleIds: [],
      location: null,
      note: '',
      beginner: false,
      lockedClasses: events.map(eventLabel),
    }
  }

  const [event] = events
  const location = normalizeLocation(event?.location)
  return {
    weekday,
    danceStyleIds: [...new Set(relationIDs(event?.danceStyles))],
    location: locationsEqual(location, defaultLocation) ? null : location,
    note: String(event?.description?.de || event?.description?.en || '').trim(),
    beginner: Boolean(event?.beginner),
  }
}

export const rowsFromEvents = (
  events: any[],
  defaultLocation: CourseLocation | null,
  today: string,
): CourseRow[] => {
  const grouped = groupByWeekday(events, today)
  return WEEKDAYS.map((weekday) => rowForEvents(weekday, grouped.get(weekday)!, defaultLocation))
}

export type CourseOperation =
  | { kind: 'create'; data: Record<string, unknown> }
  | { kind: 'delete'; id: number | string }
  | { kind: 'update'; data: Record<string, unknown>; id: number | string }

type PlanInput = {
  danceNames: Map<string, string>
  defaultLocation: CourseLocation | null
  events: any[]
  incomingRows: unknown
  organization: { id: number | string; name: string }
  today: string
}

/**
 * Turns submitted rows into the smallest set of writes. Weekdays that are not
 * submitted, or submitted unchanged, are never touched. Updates contain only
 * the edited fields, so an existing class keeps its times, end and exceptions. All rows are validated before anything is returned.
 */
export const planCourseSave = ({
  danceNames,
  defaultLocation,
  events,
  incomingRows,
  organization,
  today,
}: PlanInput): CourseOperation[] => {
  if (!Array.isArray(incomingRows)) {
    throw new APIError('Invalid course rows / Ungültige Kurszeilen', 400)
  }

  const submitted = new Map<WeekdayCode, any>()
  for (const entry of incomingRows) {
    if (!WEEKDAYS.includes(entry?.weekday)) {
      throw new APIError('Invalid weekday / Ungültiger Wochentag', 400)
    }
    submitted.set(entry.weekday, entry)
  }

  const grouped = groupByWeekday(events, today)
  const titleFor = (ids: string[]) =>
    ids
      .map((id) => danceNames.get(id))
      .filter(Boolean)
      .join(', ') || organization.name

  const operations: CourseOperation[] = []
  for (const [weekday, input] of submitted) {
    const existing = grouped.get(weekday)!
    const current = rowForEvents(weekday, existing, defaultLocation)

    const danceIDs = [...new Set(relationIDs(input.danceStyleIds))]
    const note = typeof input.note === 'string' ? input.note.trim() : ''
    const location = normalizeLocation(input.location)
    const beginner = typeof input.beginner === 'boolean' ? input.beginner : current.beginner

    const dancesChanged =
      danceIDs.length !== current.danceStyleIds.length ||
      danceIDs.some((id) => !current.danceStyleIds.includes(id))
    const noteChanged = note !== current.note
    const locationChanged = !sameLocationValue(location, current.location)
    const beginnerChanged = beginner !== current.beginner
    if (!dancesChanged && !noteChanged && !locationChanged && !beginnerChanged) continue

    if (current.lockedClasses) {
      throw new APIError(
        `Several or special classes exist on ${weekday}; they cannot be edited here. Please reload the page. / Am ${weekday} gibt es mehrere oder besondere Kurse, die hier nicht bearbeitet werden können. Bitte die Seite neu laden.`,
        409,
      )
    }

    const event = existing[0]
    // On an empty weekday a lone tick falls through to the dance style error;
    // it does not keep an existing class from being removed.
    if (!danceIDs.length && !note && !location && (event || !beginner)) {
      if (event) operations.push({ kind: 'delete', id: event.id })
      continue
    }

    if (!danceIDs.length) {
      throw new APIError(
        `Please select at least one dance style for ${weekday}. / Bitte mindestens einen Tanzstil für ${weekday} auswählen.`,
        400,
      )
    }
    const unknownDance = danceIDs.find((id) => !danceNames.has(id))
    if (unknownDance) {
      throw new APIError(`Unknown dance style: ${unknownDance} / Unbekannter Tanzstil`, 400)
    }
    if (note.length > DESCRIPTION_MAX_LENGTH) {
      throw new APIError(
        `Notes may be at most ${DESCRIPTION_MAX_LENGTH} characters / Notizen dürfen höchstens ${DESCRIPTION_MAX_LENGTH} Zeichen lang sein`,
        400,
      )
    }
    if (
      locationChanged &&
      location?.address &&
      (typeof location.lat !== 'number' || typeof location.lng !== 'number')
    ) {
      throw new APIError(
        `The address for ${weekday} needs coordinates. / Die Adresse für ${weekday} benötigt Koordinaten.`,
        400,
      )
    }

    if (event) {
      const data: Record<string, unknown> = { _status: 'published' }
      if (dancesChanged) {
        data.danceStyles = danceIDs.map(rawID)
        // Follow the dance styles only if the title was generated from them.
        if (event.title === titleFor(current.danceStyleIds)) data.title = titleFor(danceIDs)
      }
      if (noteChanged) data.description = { de: note, en: note }
      if (beginnerChanged) data.beginner = beginner
      if (locationChanged) data.location = locationForSave(location ?? defaultLocation)
      operations.push({ kind: 'update', id: event.id, data })
      continue
    }

    operations.push({
      kind: 'create',
      data: {
        title: titleFor(danceIDs),
        type: 'class',
        description: { de: note, en: note },
        organizers: [organization.id],
        danceStyles: danceIDs.map(rawID),
        beginner,
        location: locationForSave(location ?? defaultLocation),
        schedule: [
          {
            blockType: 'recurring',
            frequency: 'weekly',
            interval: 1,
            weekdays: [weekday],
            startDate: today,
            endMode: 'never',
          },
        ],
        exceptions: {},
        _status: 'published',
      },
    })
  }
  return operations
}
