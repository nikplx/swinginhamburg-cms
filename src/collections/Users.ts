import {
  canReadUser,
  hiddenForLowerRoles,
  isAdmin,
  isAdminField,
  isAtLeastWriterUser,
} from '@/access'
import { adminOnlyApiKeys } from '@/hooks/users/adminOnlyApiKeys'
import type { CollectionConfig } from 'payload'

const setupEmailSubject = 'Set up your account at swinginhamburg.de'

const setupEmailHTML = (token: string, user: { email?: string }) => {
  const setupURL = `${process.env.DOMAIN || 'http://localhost:3000'}/admin/reset/${token}`

  return `
    <h1>Welcome, ${user.email}!</h1>
    <p>You have been invited to manage your organization's description and events.</p>
    <p><a href="${setupURL}">Click here to set your password and activate your account</a></p>
  `
}

export const Users: CollectionConfig = {
  slug: 'users',
  labels: {
    singular: { de: 'Benutzer', en: 'User' },
    plural: { de: 'Benutzer', en: 'Users' },
  },
  access: {
    read: canReadUser,
    update: isAdmin,
    create: isAdmin,
    delete: isAdmin,
  },
  admin: {
    hidden: hiddenForLowerRoles,
    useAsTitle: 'email',
  },
  auth: {
    useAPIKey: true,
    forgotPassword: {
      generateEmailSubject: () => setupEmailSubject,
      generateEmailHTML: (req) => (req ? setupEmailHTML(req.token ?? '', req.user) : ''),
    },
  },

  hooks: {
    beforeChange: [adminOnlyApiKeys],
    afterChange: [
      async ({ doc, operation, req }) => {
        if (operation === 'create') {
          try {
            // Only create the token here and send the email ourselves: when
            // `forgotPassword` sends it, it looks the user up outside of this
            // transaction, does not find them yet and silently does nothing.
            const token = await req.payload.forgotPassword({
              collection: 'users',
              data: {
                email: doc.email,
              },
              req,
              disableEmail: true,
            })
            if (!token) throw new Error(`No reset token created for user ${doc.id}`)

            await req.payload.sendEmail({
              to: doc.email,
              subject: setupEmailSubject,
              html: setupEmailHTML(token, doc),
            })
            console.log(`Invite email dispatched to ${doc.email}`)
          } catch (error) {
            console.error('Failed to trigger invite email:', error)
          }
        }
      },
    ],
  },

  fields: [
    // Email added by default
    // Add more fields as needed
    {
      // Payload's own field; restricted so only admins see the API key section.
      name: 'apiKey',
      type: 'text',
      access: { create: isAdminField, read: () => false, update: isAdminField },
    },
    {
      name: 'role',
      type: 'select',
      required: true,
      defaultValue: 'guest',
      label: { de: 'Rolle', en: 'Role' },
      options: [
        { value: 'admin', label: { de: 'Administrator:in', en: 'Admin' } },
        { value: 'writer', label: { de: 'Redakteur:in', en: 'Writer' } },
        { value: 'school', label: { de: 'Schule', en: 'School' } },
        { value: 'guest', label: { de: 'Gast', en: 'Guest' } },
      ],
      access: {
        update: isAdminField,
      },
      admin: {
        description: {
          de: 'Redakteur:innen und Administrator:innen verwalten alle Inhalte. Schulen und Gäste sehen nur ihre eigenen Organisationen und deren Veranstaltungen.',
          en: 'Writers and admins manage all content. Schools and guests only see their own organizations and their events.',
        },
      },
    },
    {
      name: 'organizations',
      type: 'join',
      collection: 'organizations',
      on: 'members',
      label: { de: 'Organisationen', en: 'Organizations' },
      admin: {
        defaultColumns: ['name', 'kind'],
        // Lower roles cannot query `members`, so the list would fail to load on
        // their account page.
        condition: (_data, _siblingData, { user }) => isAtLeastWriterUser(user),
        description: {
          de: 'Organisationen, deren Beschreibung, Links und Standard-Ort dieser Benutzer bearbeiten darf.',
          en: 'Organizations whose description, links and default location this user may edit.',
        },
      },
    },
  ],
}
