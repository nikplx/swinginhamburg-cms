import React from 'react'
import { Card } from '@payloadcms/ui'
import { formatAdminURL } from 'payload/shared'

type Props = {
  i18n?: { language?: string }
  payload?: { config?: { routes?: { admin?: string } } }
  user?: unknown
}

/**
 * Dashboard entry for the Courses view. Payload's own dashboard cards only
 * cover collections and globals, so custom views need their own. Reuses the
 * `collections` classes to get the same responsive card grid.
 */
export default function CoursesDashboardCard({ i18n, payload, user }: Props) {
  if (!user) return null

  const english = i18n?.language === 'en'
  const href = formatAdminURL({
    adminRoute: payload?.config?.routes?.admin ?? '/admin',
    path: '/courses',
  })

  return (
    <div className="collections courses-dashboard">
      <div className="collections__wrap">
        <div className="collections__group">
          <h2 className="collections__label">{english ? 'Course schedule' : 'Kursplan'}</h2>
          <ul className="collections__card-list">
            <li>
              <Card
                id="card-courses"
                title={english ? 'Courses' : 'Kurse'}
                titleAs="h3"
                buttonAriaLabel={english ? 'Edit courses' : 'Kurse bearbeiten'}
                href={href}
              />
            </li>
          </ul>
        </div>
      </div>
    </div>
  )
}
