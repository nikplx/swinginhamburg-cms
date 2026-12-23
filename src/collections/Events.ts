import type { CollectionConfig, Field, PayloadRequest } from 'payload'
import {
  eventCreate,
  eventDelete,
  eventRead,
  eventUpdate,
  isAtLeastWriterField,
  memberOrganizationIDs,
} from '@/access'
import { locationGroup } from '@/fields/location'
import {
  deriveEventFields,
  enforceEventOrganizerScope,
  prepareEvent,
  restrictEventDelete,
} from '@/hooks/events/prepare'
import { invalidateOccurrencesCache } from '@/lib/occurrences/cache'
import { scheduleProblems } from '@/lib/occurrences/schedule'
import { validateExceptions } from '@/lib/occurrences/prune'
import { isTimeString } from '@/lib/occurrences/time'
import { CLASS_LIKE_TYPES, SCHEDULE_LIMITS, type EventType } from '@/lib/occurrences/types'

/** Plain-text event description, edited in both languages in one place. */
const DESCRIPTION_MAX_LENGTH = 2000

const descriptionField = (name: 'de' | 'en', label: string): Field => ({
  name,
  type: 'textarea',
  required: true,
  maxLength: DESCRIPTION_MAX_LENGTH,
  label,
  admin: {
    rows: 6,
    components: {
      Description: '@/components/CharacterLimitDescription',
    },
  },
  // Courses only have one optional shared note, which the Courses view copies
  // into both languages. Regular events still require both descriptions.
  validate: (
    value: unknown,
    { data }: { data?: Record<string, unknown> },
  ) => {
    const text = typeof value === 'string' ? value : ''
    if (text.length > DESCRIPTION_MAX_LENGTH) {
      return 'Maximal 2000 Zeichen / Maximum 2000 characters'
    }
    if (data?.type === 'class') return true
    if (!text.trim()) {
      return 'Dieses Feld ist erforderlich. / This field is required.'
    }
    return true
  },
})

const timeField = (name: string, labelDe: string, labelEn: string): Field => ({
  name,
  type: 'text',
  label: { de: labelDe, en: labelEn },
  admin: { width: '50%' },
  validate: (value: unknown) => {
    if (value === null || value === undefined || value === '') return true
    return isTimeString(value) ? true : 'Bitte HH:mm angeben / use HH:mm'
  },
})

const timeRow = (): Field => ({
  type: 'row',
  fields: [timeField('startTime', 'Beginn', 'Start time'), timeField('endTime', 'Ende', 'End time')],
})

const dateOnly = (name: string, labelDe: string, labelEn: string): Field => ({
  name,
  type: 'date',
  required: true,
  label: { de: labelDe, en: labelEn },
  admin: { date: { pickerAppearance: 'dayOnly' } },
})

const weekdayOptions = [
  { value: 'MO', label: { de: 'Montag', en: 'Monday' } },
  { value: 'TU', label: { de: 'Dienstag', en: 'Tuesday' } },
  { value: 'WE', label: { de: 'Mittwoch', en: 'Wednesday' } },
  { value: 'TH', label: { de: 'Donnerstag', en: 'Thursday' } },
  { value: 'FR', label: { de: 'Freitag', en: 'Friday' } },
  { value: 'SA', label: { de: 'Samstag', en: 'Saturday' } },
  { value: 'SU', label: { de: 'Sonntag', en: 'Sunday' } },
]

export const Events: CollectionConfig = {
  slug: 'events',
  labels: {
    singular: { de: 'Veranstaltung', en: 'Event' },
    plural: { de: 'Veranstaltungen', en: 'Events' },
  },
  admin: {
    useAsTitle: 'title',
    defaultColumns: ['organizers', 'title', 'type', 'firstDate', '_status'],
    // Courses are stored as `type: class` events but managed in the dedicated
    // Courses view, so keep them out of the Events list and internal links.
    baseFilter: () => ({ type: { not_equals: 'class' } }),
    components: {
      edit: {
        beforeDocumentControls: ['@/components/RedirectClassEventToCourses'],
      },
    },
  },
  access: {
    read: eventRead,
    create: eventCreate,
    update: eventUpdate,
    delete: eventDelete,
  },
  // Drafts are required so unpublished edits can be staged. Deleting a draft
  // and keeping the published version works out of the box.
  versions: {
    drafts: true,
  },
  hooks: {
    beforeValidate: [prepareEvent, enforceEventOrganizerScope],
    beforeChange: [deriveEventFields],
    beforeDelete: [restrictEventDelete],
    afterChange: [() => invalidateOccurrencesCache()],
    afterDelete: [() => invalidateOccurrencesCache()],
  },
  fields: [
    {
      type: 'collapsible',
      label: { de: 'Grundlagen', en: 'Basics' },
      admin: { initCollapsed: false },
      fields: [
        {
          name: 'title',
          type: 'text',
          required: true,
          label: { de: 'Titel', en: 'Title' },
        },
        {
          name: 'type',
          type: 'select',
          required: true,
          index: true,
          defaultValue: 'event',
          label: { de: 'Art', en: 'Type' },
          options: [
            { value: 'social', label: { de: 'Social', en: 'Social' } },
            { value: 'event', label: { de: 'Event', en: 'Event' } },
            { value: 'class', label: { de: 'Kurs', en: 'Class' } },
          ],
          admin: {
            components: {
              // Hide the course option from this collection; courses are
              // managed in the dedicated Courses view.
              Field: '@/components/EventTypeField',
            },
          },
          validate: (
            value: unknown,
            { req }: { req: { context?: Record<string, unknown> } },
          ) => {
            if (value === 'social' || value === 'event') return true
            if (value === 'class' && req?.context?.allowCourseType === true) return true
            return 'Ungültige Auswahl / Invalid selection'
          },
        },
        {
          name: 'description',
          type: 'group',
          label: { de: 'Beschreibung', en: 'Description' },
          admin: {
            description: {
              de: 'Bitte beide Sprachen ausfüllen. Maximal 2000 Zeichen pro Sprache.',
              en: 'Please fill in both languages. Maximum 2000 characters per language.',
            },
          },
          fields: [
            descriptionField('de', 'Deutsch'),
            descriptionField('en', 'English'),
          ],
        },
        {
          name: 'organizers',
          type: 'relationship',
          relationTo: 'organizations',
          hasMany: true,
          required: true,
          // Users linked to exactly one organization do not have to pick it.
          defaultValue: async ({ req }: { req?: PayloadRequest }) => {
            if (!req?.user) return undefined
            const ids = await memberOrganizationIDs(req)
            return ids.length === 1 ? ids : undefined
          },
          access: {
            // Members keep the organizers of their events as they are.
            update: isAtLeastWriterField,
          },
          label: { de: 'Veranstalter:innen', en: 'Organizers' },
          admin: {
            description: {
              de: 'Mehrfachauswahl für gemeinsam ausgerichtete Veranstaltungen.',
              en: 'Select more than one for co-hosted events.',
            },
          },
        },
        {
          // Dynamic question label, shown above the dance-style relationship.
          name: 'danceStylesQuestion',
          type: 'ui',
          admin: {
            components: { Field: '@/components/DanceStylesLabel' },
          },
        },
        {
          name: 'danceStyles',
          type: 'relationship',
          relationTo: 'dances',
          hasMany: true,
          label: { de: 'Tanzstil', en: 'Dance style' },
          admin: { condition: (data) => data?.type === 'class' },
          // The required-ness depends on the sibling `type`. Payload's `required`
          // cannot express that reliably with conditional fields, so validate here.
          validate: (value: unknown, { siblingData }: { siblingData?: Record<string, unknown> }) => {
            const type = siblingData?.type as EventType | undefined
            const chosen = Array.isArray(value) ? value : []
            if (type && CLASS_LIKE_TYPES.includes(type) && chosen.length === 0) {
              return 'Für Kurse wird mindestens ein Tanzstil benötigt. / Classes need at least one dance style.'
            }
            return true
          },
        },
        // Metadata of a single event type. `clearForeignMetadata` empties it
        // when an event changes to another type.
        {
          name: 'musicStyle',
          type: 'select',
          defaultValue: 'mid',
          label: { de: 'Musikstil', en: 'Music style' },
          options: [
            { value: 'slow', label: { de: 'Langsam', en: 'Slow' } },
            { value: 'mid', label: { de: 'Mittleres Tempo', en: 'Middle Tempo' } },
            { value: 'fast', label: { de: 'Schnell', en: 'Fast' } },
          ],
          admin: {
            condition: (data) => data?.type === 'social',
            components: { Field: '@/components/MusicStyleField' },
          },
        },
        {
          name: 'liveMusic',
          type: 'checkbox',
          defaultValue: false,
          label: { de: 'Live-Musik?', en: 'Live music?' },
          admin: { condition: (data) => data?.type === 'social' },
        },
        {
          name: 'category',
          type: 'select',
          defaultValue: 'other',
          label: { de: 'Kategorie', en: 'Category' },
          options: [
            { value: 'festival', label: { de: 'Festival', en: 'Festival' } },
            { value: 'workshop', label: { de: 'Workshop', en: 'Workshop' } },
            { value: 'other', label: { de: 'Sonstiges', en: 'Other' } },
          ],
          admin: {
            condition: (data) => data?.type === 'event',
            isClearable: false,
          },
        },
        {
          // Edited in the Courses view.
          name: 'beginner',
          type: 'checkbox',
          defaultValue: false,
          label: { de: 'Anfänger:innen?', en: 'Beginner?' },
          admin: { condition: (data) => data?.type === 'class' },
        },
      ],
    },
    {
      type: 'collapsible',
      label: { de: 'Ort', en: 'Location' },
      admin: { initCollapsed: false },
      fields: [
        {
          name: 'organizerLocationDefault',
          type: 'ui',
          admin: { components: { Field: '@/components/OrganizerLocationDefault' } },
        },
        locationGroup('location', 'Ort', 'Location', {
          readOnlyParts: true,
          hideAddress: true,
          hideLabel: true,
        }),
      ],
    },
    {
      type: 'collapsible',
      label: { de: 'Zeitplan', en: 'Schedule' },
      admin: { initCollapsed: false },
      fields: [
        {
          name: 'schedule',
      type: 'blocks',
      minRows: 1,
      maxRows: 1,
      required: true,
      label: { de: 'Zeitplan', en: 'Schedule' },
      admin: {
        // Replaces the default blocks UI with the calendar-style editor plus
        // live preview. The field itself is still a normal blocks field.
        components: {
          Field: '@/components/ScheduleField',
        },
      },
      validate: (value: unknown) => {
        const problems = scheduleProblems(value as any)
        return problems.length ? problems.join('; ') : true
      },
      blocks: [
        {
          slug: 'once',
          labels: {
            singular: { de: 'Einmalig', en: 'Once' },
            plural: { de: 'Einmalig', en: 'Once' },
          },
          fields: [
            dateOnly('date', 'Datum', 'Date'),
            timeRow(),
          ],
        },
        {
          slug: 'dates',
          labels: {
            singular: { de: 'Bestimmte Termine', en: 'Specific dates' },
            plural: { de: 'Bestimmte Termine', en: 'Specific dates' },
          },
          fields: [
            {
              name: 'dates',
              type: 'array',
              minRows: 1,
              required: true,
              label: { de: 'Termine', en: 'Dates' },
              fields: [dateOnly('date', 'Datum', 'Date'), timeRow()],
            },
          ],
        },
        {
          slug: 'recurring',
          labels: {
            singular: { de: 'Regelmäßig', en: 'Recurring' },
            plural: { de: 'Regelmäßig', en: 'Recurring' },
          },
          fields: [
            {
              name: 'frequency',
              type: 'select',
              required: true,
              defaultValue: 'weekly',
              label: { de: 'Wiederholung', en: 'Repeat' },
              options: [
                { value: 'weekly', label: { de: 'Wöchentlich', en: 'Weekly' } },
                { value: 'monthly', label: { de: 'Monatlich', en: 'Monthly' } },
              ],
            },
            {
              name: 'interval',
              type: 'number',
              min: 1,
              max: SCHEDULE_LIMITS.interval,
              defaultValue: 1,
              label: { de: 'Intervall', en: 'Interval' },
              admin: {
                description: {
                  de: 'Alle N Wochen bzw. Monate (1 = jede Woche / jeder Monat).',
                  en: 'Every N weeks or months (1 = every week / month).',
                },
              },
            },
            {
              name: 'weekdays',
              type: 'select',
              hasMany: true,
              label: { de: 'Wochentage', en: 'Weekdays' },
              options: weekdayOptions,
              admin: { condition: (data) => data?.frequency !== 'monthly' },
            },
            {
              name: 'monthlyMode',
              type: 'select',
              defaultValue: 'dayOfMonth',
              label: { de: 'Monatsregel', en: 'Monthly rule' },
              options: [
                { value: 'dayOfMonth', label: { de: 'Tag im Monat', en: 'Day of month' } },
                {
                  value: 'nthWeekday',
                  label: { de: 'n-ter Wochentag', en: 'Nth weekday' },
                },
              ],
              admin: { condition: (data) => data?.frequency === 'monthly' },
            },
            {
              name: 'dayOfMonth',
              type: 'number',
              min: 1,
              max: 31,
              label: { de: 'Tag', en: 'Day' },
              admin: {
                condition: (data) =>
                  data?.frequency === 'monthly' && data?.monthlyMode !== 'nthWeekday',
              },
            },
            {
              name: 'nthWeekday',
              type: 'select',
              label: { de: 'Welcher', en: 'Which' },
              options: [
                { value: '1', label: { de: '1.', en: '1st' } },
                { value: '2', label: { de: '2.', en: '2nd' } },
                { value: '3', label: { de: '3.', en: '3rd' } },
                { value: '4', label: { de: '4.', en: '4th' } },
                { value: '-1', label: { de: 'Letzter', en: 'Last' } },
              ],
              admin: {
                condition: (data) =>
                  data?.frequency === 'monthly' && data?.monthlyMode === 'nthWeekday',
              },
            },
            {
              name: 'weekday',
              type: 'select',
              label: { de: 'Wochentag', en: 'Weekday' },
              options: weekdayOptions,
              admin: {
                condition: (data) =>
                  data?.frequency === 'monthly' && data?.monthlyMode === 'nthWeekday',
              },
            },
            dateOnly('startDate', 'Startdatum', 'Start date'),
            timeRow(),
            {
              name: 'endMode',
              type: 'select',
              required: true,
              defaultValue: 'never',
              label: { de: 'Ende', en: 'End' },
              options: [
                { value: 'never', label: { de: 'Nie', en: 'Never' } },
                { value: 'until', label: { de: 'Bis zum Datum', en: 'Until date' } },
                { value: 'count', label: { de: 'Nach Anzahl', en: 'After count' } },
              ],
            },
            {
              name: 'until',
              type: 'date',
              label: { de: 'Bis', en: 'Until' },
              admin: {
                date: { pickerAppearance: 'dayOnly' },
                condition: (data) => data?.endMode === 'until',
              },
            },
            {
              name: 'count',
              type: 'number',
              min: 1,
              max: SCHEDULE_LIMITS.count,
              label: { de: 'Anzahl Termine', en: 'Number of occurrences' },
              admin: { condition: (data) => data?.endMode === 'count' },
            },
          ],
        },
        {
          slug: 'course',
          labels: {
            singular: { de: 'Kurs-Block', en: 'Course block' },
            plural: { de: 'Kurs-Blöcke', en: 'Course blocks' },
          },
          fields: [
            dateOnly('startDate', 'Startdatum', 'Start date'),
            {
              name: 'weekday',
              type: 'select',
              required: true,
              label: { de: 'Wochentag', en: 'Weekday' },
              options: weekdayOptions,
            },
            timeRow(),
            {
              name: 'sessions',
              type: 'number',
              required: true,
              min: 1,
              max: SCHEDULE_LIMITS.sessions,
              defaultValue: 6,
              label: { de: 'Anzahl Einheiten', en: 'Number of sessions' },
            },
            {
              name: 'skipDates',
              type: 'array',
              label: { de: 'Ausfalltermine', en: 'Skip dates' },
              labels: {
                singular: { de: 'Ausfalltermin', en: 'Skip date' },
                plural: { de: 'Ausfalltermine', en: 'Skip dates' },
              },
              admin: {
                description: {
                  de: 'Diese Termine zählen nicht mit; die Anzahl der Einheiten bleibt erhalten.',
                  en: 'Skipped dates do not reduce the session count.',
                },
              },
              fields: [dateOnly('date', 'Datum', 'Date')],
            },
          ],
        },
      ],
    },
    {
      name: 'exceptions',
      type: 'json',
      label: { de: 'Ausnahmen', en: 'Exceptions' },
      admin: {
        // Edited through the exception table in the schedule preview. Keep the
        // field stored, but do not expose the raw JSON to editors.
        hidden: true,
        description: {
          de: 'Wird von der Vorschau gepflegt: Schlüssel ist das lokale Datum (YYYY-MM-DD).',
          en: 'Maintained by the preview: keyed by local date (YYYY-MM-DD).',
        },
      },
      validate: (value: unknown) => validateExceptions(value),
    },
      ],
    },
    {
      name: 'firstDate',
      type: 'date',
      index: true,
      label: { de: 'Erster Termin', en: 'First date' },
      admin: {
        hidden: true,
        readOnly: true,
        date: { pickerAppearance: 'dayOnly' },
        description: {
          de: 'Berechnet, nicht bearbeiten.',
          en: 'Derived, do not edit.',
        },
      },
    },
    {
      name: 'lastDate',
      type: 'date',
      index: true,
      label: { de: 'Letzter Termin', en: 'Last date' },
      admin: {
        hidden: true,
        readOnly: true,
        date: { pickerAppearance: 'dayOnly' },
        description: {
          de: 'Leer bei offenen Serien.',
          en: 'Empty for open-ended series.',
        },
      },
    },
  ],
}
