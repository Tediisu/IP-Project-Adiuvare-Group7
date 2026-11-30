import { type ReactNode, useEffect } from 'react'
import { Link } from 'react-router'
import calendarIcon from '../assets/icons/calendar.svg'
import moonIcon from '../assets/icons/moon.svg'
import { useTheme } from '../hooks/useTheme'
import './LegalPage.css'

/**
 * Where people can reach the team about their data or these terms. Leave empty to show the team's
 * name instead of an email address.
 */
export const CONTACT_EMAIL = ''

/** "email us at x" when an address is set, otherwise the team's name. */
export function Contact() {
  return CONTACT_EMAIL ? (
    <>
      email us at <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>
    </>
  ) : (
    <>contact the Adiuvare team (IP Project Group 7)</>
  )
}

export const EFFECTIVE_DATE = 'November 30, 2026'

interface LegalPageProps {
  title: string
  /** The other legal page, linked at the bottom. */
  other: { to: string; label: string }
  children: ReactNode
}

/** Shared layout for the Terms of Service and Privacy Policy pages. */
function LegalPage({ title, other, children }: LegalPageProps) {
  const { toggleTheme } = useTheme()

  useEffect(() => {
    document.title = `${title} · Adiuvare`
    window.scrollTo(0, 0)
    return () => {
      document.title = 'Adiuvare'
    }
  }, [title])

  return (
    <div className="legal">
      <header className="legal-header">
        <Link to="/" className="brand-lockup legal-brand">
          <div className="brand-mark">
            <img src={calendarIcon} alt="" width={23.993} height={23.993} />
          </div>
          <span>Adiuvare</span>
        </Link>
        <button type="button" className="icon-button" aria-label="Toggle dark mode" onClick={toggleTheme}>
          <img className="invert-dark" src={moonIcon} alt="" width={21.997} height={21.997} />
        </button>
      </header>

      <main className="legal-main">
        <article className="legal-article">
          <h1>{title}</h1>
          <p className="legal-date">Effective {EFFECTIVE_DATE}</p>
          {children}
        </article>
      </main>

      <footer className="legal-footer">
        <Link to="/">Home</Link>
        <span aria-hidden="true">·</span>
        <Link to={other.to}>{other.label}</Link>
      </footer>
    </div>
  )
}

export default LegalPage
