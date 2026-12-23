import { APIError, commitTransaction, initTransaction, killTransaction } from 'payload'
import { isAtLeastWriterUser, memberOrganizationIDs } from '@/access'
import { invalidateOccurrencesCache } from '@/lib/occurrences/cache'
import { todayLocal } from '@/lib/occurrences/time'
import { normalizeLocation, planCourseSave, rowsFromEvents } from './plan'
import type { CourseLocation, CourseRow } from './types'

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

/**
 * Organizations whose Kursplan the user may edit: all of them for writers and
 * admins, the linked ones for everyone else.
 */
export const loadEditableOrganizations = async (
  req: any,
  user: any,
): Promise<OrganizationInfo[]> => {
  let where: any
  if (!isAtLeastWriterUser(user)) {
    const memberIDs = await memberOrganizationIDs(req)
    if (!memberIDs.length) return []
    where = { id: { in: memberIDs } }
  }

  const { docs } = await req.payload.find({
    collection: 'organizations',
    where,
    depth: 0,
    pagination: false,
    sort: 'name',
    overrideAccess: false,
    req,
    user,
  })
  return docs.map(toOrganizationInfo)
}

const assertOrganizationAccess = async (
  req: any,
  user: any,
  organizationId: string | number,
): Promise<OrganizationInfo> => {
  if (!user) throw new APIError('Unauthorized', 401)

  const organization = (await loadEditableOrganizations(req, user)).find(
    ({ id }) => String(id) === String(organizationId),
  )
  if (!organization) {
    throw new APIError(
      'Du kannst nur Kurse für Organisationen bearbeiten, denen du zugeordnet bist. / You can only manage courses for organizations you are linked to.',
      403,
    )
  }
  return organization
}

const findCourseEvents = async (
  req: any,
  user: any,
  organization: OrganizationInfo,
): Promise<any[]> => {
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
  return docs
}

export const loadCourseRows = async (
  req: any,
  user: any,
  organization: OrganizationInfo,
): Promise<CourseRow[]> =>
  rowsFromEvents(
    await findCourseEvents(req, user, organization),
    organization.defaultLocation,
    todayLocal(),
  )

/**
 * Saves the submitted weekdays (see `planCourseSave` for the rules) in one
 * transaction, so a failure on Sunday cannot leave Monday already changed.
 */
export const saveCourseRows = async (
  req: any,
  user: any,
  organizationId: string | number,
  incomingRows: unknown,
): Promise<CourseRow[]> => {
  const ownsTransaction = await initTransaction(req)
  try {
    const organization = await assertOrganizationAccess(req, user, organizationId)
    const dances = await fetchDances(req, user)
    const operations = planCourseSave({
      danceNames: new Map(dances.map((dance) => [String(dance.id), danceName(dance)])),
      defaultLocation: organization.defaultLocation,
      events: await findCourseEvents(req, user, organization),
      incomingRows,
      organization,
      today: todayLocal(),
    })

    const options = {
      collection: 'events',
      context: { allowCourseType: true },
      overrideAccess: false,
      req,
      user,
    }
    for (const operation of operations) {
      if (operation.kind === 'create') {
        await req.payload.create({ ...options, data: operation.data })
      } else if (operation.kind === 'update') {
        await req.payload.update({ ...options, id: operation.id, data: operation.data })
      } else {
        await req.payload.delete({ ...options, id: operation.id })
      }
    }

    const rows = await loadCourseRows(req, user, organization)
    if (ownsTransaction) await commitTransaction(req)
    // The collection hooks clear the cache before the commit; a request in
    // between could have cached the old state again.
    if (operations.length) invalidateOccurrencesCache()
    return rows
  } catch (error) {
    if (ownsTransaction) await killTransaction(req)
    throw error
  }
}
