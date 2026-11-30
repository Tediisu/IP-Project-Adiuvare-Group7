import { useEffect, useState } from 'react'
import { request } from '../api/client'
import calendarIcon from '../assets/icons/calendar.svg'
import googleIcon from '../assets/icons/google.svg'
import Modal, { ModalCloseButton } from './Modal'
import TurnstileWidget from './TurnstileWidget'
import './AuthModal.css'

interface AuthModalProps {
  onClose: () => void
  /** Called once the server has started this browser's guest session. */
  onGuest: () => void
}

/** Turnstile setup: still loading, turned off on this server (null), or the public site key. */
type Check = { kind: 'loading' } | { kind: 'off' } | { kind: 'on'; siteKey: string }

function AuthModal({ onClose, onGuest }: AuthModalProps) {
  const [connecting, setConnecting] = useState<string | null>(null)
  const [check, setCheck] = useState<Check>({ kind: 'loading' })
  const [token, setToken] = useState<string | null>(null)
  // Changing this remounts the widget for a fresh check, since each token works only once.
  const [attempt, setAttempt] = useState(0)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    request<{ site_key: string | null }>('/auth/turnstile')
      .then(({ site_key }) => setCheck(site_key ? { kind: 'on', siteKey: site_key } : { kind: 'off' }))
      .catch(() => setError('Could not reach the server. Please try again.'))
  }, [])

  const verified = check.kind === 'off' || (check.kind === 'on' && token !== null)

  function retryCheck(message: string) {
    setError(message)
    setToken(null)
    setAttempt((n) => n + 1)
  }

  function handleGoogleSignIn() {
    setConnecting('Connecting to Google...')
    const query = token ? `?turnstile=${encodeURIComponent(token)}` : ''
    window.location.assign(`/api/auth/google/login${query}`)
  }

  async function handleGuest() {
    setConnecting('Starting your guest session...')
    setError(null)
    try {
      await request('/auth/guest', { method: 'POST', body: JSON.stringify({ token }) })
      onGuest()
    } catch (err) {
      setConnecting(null)
      retryCheck((err as Error).message)
    }
  }

  return (
    <Modal onClose={onClose} labelledBy="auth-modal-title" width={384} className="modal-compact auth-modal">
      <ModalCloseButton onClick={onClose} />

      <div className="auth-modal-heading">
        <div className="brand-mark">
          <img src={calendarIcon} alt="" width={23.993} height={23.993} />
        </div>
        <h2 id="auth-modal-title">Get started</h2>
        <p>Create your account — it's free</p>
      </div>

      {connecting ? (
        <div className="auth-modal-connecting" role="status">
          <div className="spinner" />
          <p>{connecting}</p>
        </div>
      ) : (
        <div className="auth-modal-options">
          {check.kind === 'on' && (
            <TurnstileWidget
              key={attempt}
              siteKey={check.siteKey}
              onToken={setToken}
              onLoadError={() => setError('The security check could not load. Check your connection and reopen this window.')}
            />
          )}
          <button type="button" className="google-button" onClick={handleGoogleSignIn} disabled={!verified}>
            <img src={googleIcon} alt="" width={20} height={20} />
            Continue with Google
          </button>
          <button type="button" className="link-button" onClick={handleGuest} disabled={!verified}>
            Continue as guest
          </button>
          {check.kind === 'on' && !token && !error && (
            <p className="auth-modal-hint">Checking that you're human…</p>
          )}
          {error && <p className="form-error">{error}</p>}
        </div>
      )}

      <p className="auth-modal-legal">
        {/* New tabs, so reading them doesn't close this window or lose the security check. */}
        By continuing, you agree to our{' '}
        <a href="/terms" target="_blank" rel="noopener">
          Terms
        </a>{' '}
        and{' '}
        <a href="/privacy" target="_blank" rel="noopener">
          Privacy Policy
        </a>
      </p>
    </Modal>
  )
}

export default AuthModal
