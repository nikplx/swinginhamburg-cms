'use client'

import React from 'react'
import { Link, useAuth, useConfig } from '@payloadcms/ui'
import { usePathname } from 'next/navigation'
import { formatAdminURL } from 'payload/shared'
import { useAdminText } from './useAdminText'

/** Sidebar entry for the weekly Courses view, shown below Veranstaltungen. */
export default function CoursesNavLink() {
  const t = useAdminText()
  const { user } = useAuth()
  const { config } = useConfig()
  const pathname = usePathname()

  const role = (user as { role?: string } | null)?.role
  if (!role || role === 'guest') return null

  const href = formatAdminURL({
    adminRoute: config.routes.admin,
    path: '/courses',
    serverURL: config.serverURL,
  })
  const isActive = pathname === href || pathname.startsWith(`${href}/`)
  const label = t('Kurse', 'Courses')

  return (
    <div className="nav-group courses-nav-group">
      <div className="courses-nav-group__links">
        <Link className={`nav__link${isActive ? ' courses-nav-link--active' : ''}`} href={href}>
          {isActive && <div className="nav__link-indicator" />}
          <span className="nav__link-label">{label}</span>
        </Link>
      </div>
    </div>
  )
}
