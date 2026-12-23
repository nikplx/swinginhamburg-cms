import React from 'react'

type Props = {
  user?: { role?: string | null } | null
  req?: { user?: { role?: string | null } | null }
}

/**
 * Server-rendered admin header hook: school-role editors work with explicit
 * German/English fields, so the document locale switcher is hidden for them.
 */
export default function HideLocaleSwitcherForSchool({ user, req }: Props) {
  const role = user?.role ?? req?.user?.role
  if (role !== 'school') return null

  return (
    <style>{`
      .app-header__localizer,
      .app-header__localizer-spacing {
        display: none !important;
      }
    `}</style>
  )
}
