import { APIError } from 'payload'
import { isAtLeastWriterUser, memberOrganizationIDs } from '@/access'
import { formatAddress, hasAddressParts } from '@/lib/location'
import {
  WEEKDAYS,
  type WeekdayCode,
} from '@/lib/occurrences/types'
import { toLocalDateValue, todayLocal } from '@/lib/occurrences/time'
import { weekdayCodeForDate } from '@/lib/occurrences/schedule'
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

export type DanceInfo = {
  id: number | string
  nameDe: string
  nameEn: string
  shortName: string
  slug: string
}

export type OrganizationInfo = {
  id: number | string
  name: string
  slug?: string
  defaultLocation: CourseLocation | null
}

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
  const hasAny =
    Boolean(result.name) ||
    Boolean(result.address) ||
    LOCATION_KEYS.some((key) => key !== 'name' && key !== 'address' && result[key] != null)
  return hasAny ? result : null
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

export const locationsEqual = (
  left: CourseLocation | null,
  right: CourseLocation | null,
): boolean => locationKey(left) === locationKey(right) && Boolean(locationKey(left))

const emptyLocation = () => {
  const result: Record<string, null> = {}
  for (const key of LOCATION_KEYS) result[key] = null
  return result
}

const relationIDs = (value: unknown): (number | string)[] =>
  (Array.isArray(value) ? value : [])
    .map((entry: any) => (entry && typeof entry === 'object' ? entry.id : entry))
    .filter((id): id is number | string => id !== null && id !== undefined && id !== '')

const rawID = (id: string | number): number | string => {
  if (typeof id === 'number') return id
  return /^\d+$/.test(id) ? Number(id) : id
}

const asLocalizedName = (value: unknown): { de: string; en: string } => {
  if (typeof value === 'string') return { de: value, en: value }
  if (value && typeof value === 'object') {
    const source = value as Record<string, unknown>
    const de = typeof source.de === 'string' ? source.de : ''
    const en = typeof source.en === 'string' ? source.en : ''
    return { de, en }
  }
  return { de: '', en: '' }
}

export const danceName = (dance: DanceInfo, language: 'de' | 'en' = 'de'): string => {
  if (language === 'en') return dance.nameEn || dance.nameDe || dance.shortName || dance.slug
  return dance.nameDe || dance.nameEn || dance.shortName || dance.slug
}

export const fetchDances = async (req: any, user: any): Promise<DanceInfo[]> => {
  const result = await req.payload.find({
    collection: 'dances',
    depth: 0,
    pagination: false,
    locale: 'all',
    overrideAccess: false,
    req,
    user,
  })

  return result.docs.map((dance: any) => {
    const names = asLocalizedName(dance.name)
    return {
      id: dance.id,
      nameDe: names.de,
      nameEn: names.en,
      shortName: dance.shortName || '',
      slug: dance.slug || '',
    }
  })
}

export const toOrganizationInfo = (organization: any): OrganizationInfo => ({
  id: organization.id,
  name: organization.name || '',
  slug: organization.slug,
  defaultLocation: normalizeLocation(organization.defaultLocation),
})

export const loadAccessibleOrganizations = async (
  req: any,
  user: any,
): Promise<{ canChooseOrganization: boolean; organizations: OrganizationInfo[] }> => {
  const canChooseOrganization = isAtLeastWriterUser(user)
  let where: any
  if (!canChooseOrganization) {
    const memberIDs = await memberOrganizationIDs(req)
    if (!memberIDs.length) return { canChooseOrganization, organizations: [] }
    where = { id: { in: memberIDs } }
  }

  const result = await req.payload.find({
    collection: 'organizations',
    where,
    depth: 0,
    pagination: false,
    sort: 'name',
    overrideAccess: false,
    req,
    user,
  })

  return {
    canChooseOrganization,
    organizations: result.docs.map(toOrganizationInfo),
  }
}

export const assertOrganizationAccess = async (
  req: any,
  user: any,
  organizationId: string | number,
): Promise<OrganizationInfo> => {
  if (!user) throw new APIError('Unauthorized', 401)

  const organization = await req.payload.findByID({
    collection: 'organizations',
    id: rawID(organizationId),
    depth: 0,
    overrideAccess: false,
    req,
    user,
  })

  if (!isAtLeastWriterUser(user)) {
    const memberIDs = await memberOrganizationIDs(req)
    const allowed = memberIDs.some((id) => String(id) === String(organization.id))
    if (!allowed) {
      throw new APIError(
        'Du kannst nur Kurse für Organisationen bearbeiten, denen du zugeordnet bist. / You can only manage courses for organizations you are linked to.',
        403,
      )
    }
  }

  return toOrganizationInfo(organization)
}

const weekdayForEvent = (event: any): WeekdayCode | null => {
  const block = Array.isArray(event?.schedule) ? event.schedule[0] : event?.schedule
  if (!block) return null
  if (block.blockType === 'recurring' && block.frequency === 'weekly') {
    const weekdays = (block.weekdays ?? []) as WeekdayCode[]
    return weekdays.find((code) => WEEKDAYS.includes(code)) ?? null
  }
  if (block.blockType === 'course' && block.weekday && WEEKDAYS.includes(block.weekday)) {
    return block.weekday as WeekdayCode
  }
  if (block.blockType === 'once') {
    const date = toLocalDateValue(block.date)
    return date ? weekdayCodeForDate(date) : null
  }
  if (block.blockType === 'dates') {
    const date = toLocalDateValue(block.dates?.[0]?.date)
    return date ? weekdayCodeForDate(date) : null
  }
  return null
}

const emptyRow = (weekday: WeekdayCode): CourseRow => ({
  weekday,
  danceStyleIds: [],
  location: null,
  note: '',
})

export const loadCourseRows = async (
  req: any,
  user: any,
  organization: OrganizationInfo,
): Promise<CourseRow[]> => {
  const { docs } = await req.payload.find({
    collection: 'events',
    where: {
      and: [
        { type: { equals: 'class' } },
        { organizers: { in: [organization.id] } },
      ],
    },
    depth: 0,
    pagination: false,
    sort: 'id',
    overrideAccess: false,
    req,
    user,
  })

  const rows = new Map<WeekdayCode, CourseRow>(
    WEEKDAYS.map((weekday) => [weekday, emptyRow(weekday)]),
  )

  for (const event of docs as any[]) {
    const weekday = weekdayForEvent(event)
    if (!weekday) continue
    const row = rows.get(weekday)!

    for (const id of relationIDs(event.danceStyles)) {
      const value = String(id)
      if (!row.danceStyleIds.includes(value)) row.danceStyleIds.push(value)
    }

    const eventLocation = normalizeLocation(event.location)
    if (
      !row.location &&
      eventLocation &&
      !locationsEqual(eventLocation, organization.defaultLocation)
    ) {
      row.location = eventLocation
    }

    if (!row.note) {
      const note = event.description?.de || event.description?.en || ''
      if (typeof note === 'string' && note.trim()) row.note = note.trim()
    }
  }

  return WEEKDAYS.map((weekday) => rows.get(weekday)!)
}

const groupExistingEvents = async (
  req: any,
  user: any,
  organization: OrganizationInfo,
): Promise<Map<WeekdayCode, any[]>> => {
  const { docs } = await req.payload.find({
    collection: 'events',
    where: {
      and: [
        { type: { equals: 'class' } },
        { organizers: { in: [organization.id] } },
      ],
    },
    depth: 0,
    pagination: false,
    sort: 'id',
    overrideAccess: false,
    req,
    user,
  })

  const grouped = new Map<WeekdayCode, any[]>()
  for (const event of docs as any[]) {
    const weekday = weekdayForEvent(event)
    if (!weekday) continue
    const list = grouped.get(weekday) ?? []
    list.push(event)
    grouped.set(weekday, list)
  }
  return grouped
}

const startDateForEvent = (event: any): string => {
  const block = Array.isArray(event?.schedule) ? event.schedule[0] : event?.schedule
  return toLocalDateValue(block?.startDate) ?? todayLocal()
}

const canKeepExceptions = (event: any): boolean => {
  const block = Array.isArray(event?.schedule) ? event.schedule[0] : event?.schedule
  return Boolean(
    block &&
      block.blockType === 'recurring' &&
      block.frequency === 'weekly' &&
      !block.startTime &&
      !block.endTime,
  )
}

/**
 * Replace the organization's course events with one all-day weekly recurring
 * event per filled weekday. Filled rows are keyed by weekday; an empty row
 * removes the course for that weekday.
 */
export const saveCourseRows = async (
  req: any,
  user: any,
  organizationId: string | number,
  incomingRows: unknown,
): Promise<CourseRow[]> => {
  if (!Array.isArray(incomingRows)) {
    throw new APIError('Invalid course rows / Ungültige Kurszeilen', 400)
  }

  const organization = await assertOrganizationAccess(req, user, organizationId)
  const dances = await fetchDances(req, user)
  const danceByID = new Map(dances.map((dance) => [String(dance.id), dance]))
  const existingByWeekday = await groupExistingEvents(req, user, organization)

  const inputByWeekday = new Map<WeekdayCode, any>()
  for (const entry of incomingRows) {
    if (!entry || typeof entry !== 'object') continue
    const weekday = (entry as any).weekday as WeekdayCode
    if (!WEEKDAYS.includes(weekday)) {
      throw new APIError('Invalid weekday / Ungültiger Wochentag', 400)
    }
    inputByWeekday.set(weekday, entry)
  }

  const context = { allowCourseType: true }

  // Validate every row before writing anything, so an invalid row on Sunday
  // cannot leave Monday–Saturday already saved/deleted.
  const plan = WEEKDAYS.map((weekday) => {
    const input = inputByWeekday.get(weekday) ?? {}
    const requestedDanceIDs: string[] = Array.isArray(input.danceStyleIds)
      ? [
          ...new Set<string>(
            input.danceStyleIds
              .map((id: unknown) => String(id))
              .filter((id: string) => id.length > 0),
          ),
        ]
      : []
    const unknownDance = requestedDanceIDs.find((id) => !danceByID.has(id))
    if (unknownDance) {
      throw new APIError(`Unknown dance style: ${unknownDance} / Unbekannter Tanzstil`, 400)
    }

    const note = typeof input.note === 'string' ? input.note.trim() : ''
    if (note.length > DESCRIPTION_MAX_LENGTH) {
      throw new APIError(
        `Notes may be at most ${DESCRIPTION_MAX_LENGTH} characters / Notizen dürfen höchstens ${DESCRIPTION_MAX_LENGTH} Zeichen lang sein`,
        400,
      )
    }

    const locationOverride = normalizeLocation(input.location)
    if (
      locationOverride &&
      (Boolean(locationOverride.address) || hasAddressParts(locationOverride)) &&
      (typeof locationOverride.lat !== 'number' || typeof locationOverride.lng !== 'number')
    ) {
      throw new APIError(
        `The address for ${weekday} needs coordinates. / Die Adresse für ${weekday} benötigt Koordinaten.`,
        400,
      )
    }

    const active = requestedDanceIDs.length > 0 || Boolean(note) || locationOverride !== null
    if (active && requestedDanceIDs.length === 0) {
      throw new APIError(
        `Please select at least one dance style for ${weekday}. / Bitte mindestens einen Tanzstil für ${weekday} auswählen.`,
        400,
      )
    }

    return { active, locationOverride, note, requestedDanceIDs, weekday }
  })

  for (const { active, locationOverride, note, requestedDanceIDs, weekday } of plan) {
    const existing = existingByWeekday.get(weekday) ?? []
    const primary = existing[0]
    const duplicates = existing.slice(1)

    if (!active) {
      for (const event of existing) {
        await req.payload.delete({
          collection: 'events',
          id: event.id,
          context,
          overrideAccess: false,
          req,
          user,
        })
      }
      continue
    }

    const resolvedLocation = locationOverride ?? organization.defaultLocation
    const title =
      requestedDanceIDs
        .map((id) => danceName(danceByID.get(id)!))
        .filter(Boolean)
        .join(', ') || organization.name

    const data: Record<string, unknown> = {
      title,
      type: 'class',
      description: { de: note, en: note },
      danceStyles: requestedDanceIDs.map(rawID),
      location: resolvedLocation ? normalizedLocationForSave(resolvedLocation) : emptyLocation(),
      schedule: [
        {
          blockType: 'recurring',
          frequency: 'weekly',
          interval: 1,
          weekdays: [weekday],
          startDate: startDateForEvent(primary),
          endMode: 'never',
        },
      ],
      exceptions: primary && canKeepExceptions(primary) ? primary.exceptions ?? {} : {},
      _status: 'published',
    }

    if (primary) {
      if (primary.level) data.level = primary.level
      await req.payload.update({
        collection: 'events',
        id: primary.id,
        data,
        context,
        overrideAccess: false,
        req,
        user,
      })
      for (const duplicate of duplicates) {
        await req.payload.delete({
          collection: 'events',
          id: duplicate.id,
          context,
          overrideAccess: false,
          req,
          user,
        })
      }
    } else {
      await req.payload.create({
        collection: 'events',
        data: {
          ...data,
          organizers: [organization.id],
        },
        context,
        overrideAccess: false,
        req,
        user,
      })
    }
  }

  return loadCourseRows(req, user, organization)
}

const normalizedLocationForSave = (location: CourseLocation): CourseLocation => {
  const result: CourseLocation = {}
  for (const key of LOCATION_KEYS) {
    const value = location[key]
    if (value !== undefined && value !== null && value !== '') {
      ;(result as any)[key] = value
    }
  }
  if (!result.address && hasAddressParts(result)) result.address = formatAddress(result)
  return result
}
