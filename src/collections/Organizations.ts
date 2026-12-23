import type { CollectionConfig, Field } from 'payload'
import {
  isAtLeastWriter,
  isAtLeastWriterField,
  isAtLeastWriterUser,
  memberOrganizationIDs,
  publicRead,
  organizationUpdate,
} from '@/access'
import { locationGroup } from '@/fields/location'
import { invalidateOccurrencesCache } from '@/lib/occurrences/cache'
import { publicLink } from '@/lib/website'

/** Plain-text organization description, edited in both languages in one place. */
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
})

/**
 * Organizers of events: dance schools, associations/collectives, solo DJs.
 *
 * Replaces the old `schools` collection. `kind` is descriptive only; it has no
 * effect on permissions or filtering.
 *
 * Linked users (`members`) may edit the description; everything else is
 * reserved for writers and admins.
 */
export const Organizations: CollectionConfig = {
  slug: 'organizations',
  labels: {
    singular: { de: 'Organisation', en: 'Organization' },
    plural: { de: 'Organisationen', en: 'Organizations' },
  },
  admin: {
    useAsTitle: 'name',
    defaultColumns: ['name', 'kind', 'slug'],
    // Keep the public read access (so other organizations remain selectable as
    // collaborators), but only show editors the organizations they belong to
    // in the Organizations list itself. Filter by IDs because `members` is not
    // readable for school users and therefore cannot appear in their queries.
    baseFilter: async ({ req }) => {
      const user = req.user as { id?: number | string; role?: string } | null
      if (!user?.id || isAtLeastWriterUser(user)) return null
      const ids = await memberOrganizationIDs(req)
      return { id: { in: ids } }
    },
  },
  access: {
    read: publicRead,
    create: isAtLeastWriter,
    update: organizationUpdate,
    delete: isAtLeastWriter,
  },
  hooks: {
    // A renamed organization appears in cached occurrences, so clear on change.
    afterChange: [() => invalidateOccurrencesCache()],
    afterDelete: [() => invalidateOccurrencesCache()],
  },
  fields: [
    {
      name: 'name',
      type: 'text',
      required: true,
      label: { de: 'Name', en: 'Name' },
      access: { update: isAtLeastWriterField },
    },
    {
      name: 'slug',
      type: 'text',
      required: true,
      unique: true,
      index: true,
      label: { de: 'Slug', en: 'Slug' },
      access: { update: isAtLeastWriterField },
      admin: {
        description: {
          de: 'Kurzname für Links, z. B. "swing-in-hamburg".',
          en: 'Short name used in links, e.g. "swing-in-hamburg".',
        },
      },
    },
    {
      name: 'kind',
      type: 'select',
      required: true,
      defaultValue: 'school',
      label: { de: 'Art', en: 'Kind' },
      access: { update: isAtLeastWriterField },
      options: [
        { value: 'school', label: { de: 'Tanzschule', en: 'Dance school' } },
        {
          value: 'association',
          label: { de: 'Verein / Kollektiv', en: 'Association / collective' },
        },
        { value: 'individual', label: { de: 'Einzelperson', en: 'Individual' } },
        { value: 'other', label: { de: 'Sonstiges', en: 'Other' } },
      ],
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
      // Members may change the description, links and default location. These
      // have no field-level restriction, because only writers/admins and linked
      // members can reach an update at all (see `organizationUpdate`).
      fields: [
        descriptionField('de', 'Deutsch'),
        descriptionField('en', 'English'),
      ],
    },
    {
      name: 'members',
      type: 'relationship',
      relationTo: 'users',
      hasMany: true,
      label: { de: 'Zugeordnete Benutzer', en: 'Linked users' },
      access: {
        // Not public: these are user documents.
        read: isAtLeastWriterField,
        update: isAtLeastWriterField,
      },
      admin: {
        description: {
          de: 'Diese Benutzer dürfen Beschreibung, Links und Standard-Ort der Organisation bearbeiten. Die Zuordnung ist optional und wird von Redakteuren gepflegt.',
          en: 'These users may edit the description, links and default location of the organization. Linking is optional and managed by writers.',
        },
      },
    },
    {
      name: 'links',
      type: 'array',
      label: { de: 'Links', en: 'Links' },
      admin: {
        description: {
          de: 'Der erste Link wird als Website bei den Kursen angezeigt.',
          en: 'The first link is shown as the website next to classes.',
        },
      },
      labels: {
        singular: { de: 'Link', en: 'Link' },
        plural: { de: 'Links', en: 'Links' },
      },
      fields: [
        {
          type: 'row',
          fields: [
            {
              name: 'label',
              type: 'text',
              required: true,
              label: { de: 'Bezeichnung', en: 'Label' },
              admin: { width: '40%' },
            },
            {
              name: 'url',
              type: 'text',
              required: true,
              label: { de: 'URL', en: 'URL' },
              admin: { width: '60%' },
              hooks: { beforeValidate: [({ value }) => publicLink(value) ?? value] },
              validate: (value: unknown) =>
                publicLink(value) !== null ||
                'Bitte eine gültige Webadresse eingeben. / Please enter a valid web address.',
            },
          ],
        },
      ],
    },
    locationGroup('defaultLocation', 'Standard-Ort', 'Default location'),
  ],
}
