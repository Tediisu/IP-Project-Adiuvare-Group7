import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import arrowRightIcon from '../assets/icons/arrow-right.svg'
import calendarIcon from '../assets/icons/calendar.svg'
import moonIcon from '../assets/icons/moon.svg'
import AuthModal from '../components/AuthModal'
import { useTheme } from '../hooks/useTheme'
import { clearSession, getSession, startGoogleSession, startGuestSession } from '../lib/session'
import './LandingPage.css'

/** Why the visitor was sent back here, from the ?signin= query, worded for them. */
const SIGNIN_NOTICES: Record<string, string> = {
  'verify-failed': "We couldn't confirm you're human. Please try signing in again.",
  expired: 'Please sign in or continue as a guest again.',
}

function LandingPage() {
  const [notice] = useState(() => SIGNIN_NOTICES[new URLSearchParams(window.location.search).get('signin') ?? ''])
  // Reopen the sign-in window straight away when there's a notice to act on.
  const [authOpen, setAuthOpen] = useState(() => notice !== undefined)
  // Signed in with Google: start from this browser's saved session, then confirm it with the server.
  const [signedIn, setSignedIn] = useState(() => getSession()?.guest === false)
  const { toggleTheme } = useTheme()
  const navigate = useNavigate()

  useEffect(() => {
    let cancelled = false
    fetch('/api/auth/google/status')
      .then((response) => response.json())
      .then((status: { authenticated: boolean; name?: string; email?: string }) => {
        if (cancelled) return
        if (status.authenticated && status.name) {
          startGoogleSession(status.name, status.email)
          setSignedIn(true)
        } else if (getSession()?.guest === false) {
          // The Google session ended on the server, so this browser's copy is stale.
          clearSession()
          setSignedIn(false)
        }
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [])

  // A signed-in user has nothing to log in to, so both buttons take them back to their schedule.
  const openAuth = () => (signedIn ? navigate('/dashboard') : setAuthOpen(true))

  function continueAsGuest() {
    startGuestSession()
    navigate('/dashboard')
  }

  return (
    <div className="landing">
      <header className="landing-header">
        <div className="brand-lockup">
          <div className="brand-mark">
            <img src={calendarIcon} alt="" width={23.993} height={23.993} />
          </div>
          <span>Adiuvare</span>
        </div>
        <div className="landing-actions">
          <button type="button" className="icon-button" aria-label="Toggle dark mode" onClick={toggleTheme}>
            <img className="invert-dark" src={moonIcon} alt="" width={21.997} height={21.997} />
          </button>
          <button type="button" className="btn btn-primary btn-sm" onClick={openAuth}>
            {signedIn ? 'Dashboard' : 'Login'}
          </button>
        </div>
      </header>

      <main className="landing-main">
        {notice && (
          <p className="landing-notice" role="status">
            {notice}
          </p>
        )}
        <div className="landing-hero">
          <h1>
            welcome to
            <br />
            your schedule, <span className="highlight">simplified</span>
          </h1>
          <p className="landing-tagline">
            Beautifully designed, privacy-focused, and packed with features.
            <br />
            We care about your experience, not your data.
          </p>
          <div className="landing-cta">
            <button type="button" className="btn btn-primary btn-lg btn-shadow" onClick={openAuth}>
              Get Started
              <img className="invert-dark" src={arrowRightIcon} alt="" width={17.986} height={17.986} />
            </button>
            <button type="button" className="btn btn-outline btn-lg">
              Support Us
            </button>
          </div>
        </div>
      </main>

      <footer className="landing-footer">
        © 2026 Adiuvare · Your data stays yours, always. · <Link to="/terms">Terms</Link> ·{' '}
        <Link to="/privacy">Privacy</Link>
      </footer>

      {authOpen && <AuthModal onClose={() => setAuthOpen(false)} onGuest={continueAsGuest} />}
    </div>
  )
}

export default LandingPage
