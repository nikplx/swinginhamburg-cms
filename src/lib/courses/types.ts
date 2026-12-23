import type { WeekdayCode } from '@/lib/occurrences/types'

/** Structured location override, matching the `events.location` group. */
export interface CourseLocation {
  name?: null | string
  street?: null | string
  houseNumber?: null | string
  postcode?: null | string
  district?: null | string
  city?: null | string
  address?: null | string
  lat?: null | number
  lng?: null | number
  directionsNote?: null | string
}

/**
 * One row of the Monday–Sunday Courses table. Dance style IDs are strings in
 * the admin UI (ReactSelect values) and converted back to database IDs on save.
 */
export interface CourseRow {
  weekday: WeekdayCode
  danceStyleIds: string[]
  /** `null` means "use the organization's default location". */
  location: CourseLocation | null
  note: string
  beginner: boolean
  /**
   * Set when the weekday holds classes one weekly row cannot represent
   * (several classes, a class on several weekdays, monthly classes). The row
   * is read-only then; the labels tell editors what is there.
   */
  lockedClasses?: string[]
}
