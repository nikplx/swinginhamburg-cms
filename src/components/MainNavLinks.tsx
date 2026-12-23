'use client'

import React from 'react'
import { getTranslation } from '@payloadcms/translations'
import { Link, useAuth, useConfig, useTranslation } from '@payloadcms/ui'
import { usePathname } from 'next/navigation'
import { formatAdminURL } from 'payload/shared'
import { useAdminText } from './useAdminText'

/**
 * Top of the sidebar: organizations, events and the weekly Courses view.
 * Payload can only put custom links before or after its own, so all three are
 * rendered here and its own two entries are hidden in custom.scss.
 */
export default function MainNavLinks() {
  const t = useAdminText()
  const { i18n } = useTranslation()
  const { user } = useAuth()
  const { config, getEntityConfig } = useConfig()
  const pathname = usePathname()

  if (!user) return null

  const collection = (slug: 'events' | 'organizations') => ({
    path: `/collections/${slug}` as const,
    label: getTranslation(getEntityConfig({ collectionSlug: slug }).labels.plural, i18n),
  })
  const links = [
    collection('organizations'),
    collection('events'),
    { path: '/courses' as const, label: t('Kurse', 'Courses') },
  ]

  return (
    <div className="nav-group main-nav-links">
      {links.map(({ path, label }) => {
        const href = formatAdminURL({ adminRoute: config.routes.admin, path })
        const isActive = pathname === href || pathname.startsWith(`${href}/`)
        return (
          <Link
            key={path}
            className={`nav__link${isActive ? ' main-nav-links__active' : ''}`}
            href={href}
            prefetch={false}
          >
            {isActive && <div className="nav__link-indicator" />}
            <span className="nav__link-label">{label}</span>
          </Link>
        )
      })}
    </div>
  )
}
