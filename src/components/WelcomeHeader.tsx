import React from 'react'
import BrandTitle from './BrandTitle'

type Props = {
  i18n?: { language?: string }
}

/** Friendly greeting at the top of the dashboard. */
export default function WelcomeHeader({ i18n }: Props) {
  return (
    <header className="welcome-header">
      <h1 className="welcome-header__title">
        <BrandTitle />
      </h1>
      <p className="welcome-header__greeting">
        {i18n?.language === 'en' ? 'Hello, nice to have you here!' : 'Hallo, schön, dass du da bist!'}
      </p>
    </header>
  )
}
