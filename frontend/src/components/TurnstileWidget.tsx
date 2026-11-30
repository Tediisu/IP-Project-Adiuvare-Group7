import { useEffect, useRef } from 'react'

/** The parts of Cloudflare's Turnstile script this app uses. */
interface TurnstileApi {
  render: (
    element: HTMLElement,
    options: {
      sitekey: string
      callback: (token: string) => void
      'expired-callback': () => void
      'error-callback': () => void
      theme: 'auto'
      size: 'flexible'
    },
  ) => string
  remove: (widgetId: string) => void
}

declare global {
  interface Window {
    turnstile?: TurnstileApi
  }
}

// Cloudflare requires loading the script from its own server (it can't be bundled or pinned).
const SCRIPT_URL = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
let scriptPromise: Promise<TurnstileApi> | null = null

function loadTurnstile(): Promise<TurnstileApi> {
  if (window.turnstile) return Promise.resolve(window.turnstile)
  scriptPromise ??= new Promise((resolve, reject) => {
    const script = document.createElement('script')
    script.src = SCRIPT_URL
    script.async = true
    script.onload = () => (window.turnstile ? resolve(window.turnstile) : reject(new Error('Turnstile did not load')))
    script.onerror = () => {
      scriptPromise = null
      reject(new Error('Turnstile could not be loaded'))
    }
    document.head.appendChild(script)
  })
  return scriptPromise
}

interface TurnstileWidgetProps {
  siteKey: string
  /** Called with a one-time token once the visitor passes, and with null when it expires or fails. */
  onToken: (token: string | null) => void
  /** Called when the widget can't load at all, e.g. Cloudflare is blocked on this network. */
  onLoadError: () => void
}

/**
 * Cloudflare's "verify you are human" check. Usually it passes on its own without a click.
 * Tokens work once: to check again (e.g. after a failed attempt), remount this with a new `key`.
 */
function TurnstileWidget({ siteKey, onToken, onLoadError }: TurnstileWidgetProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const callbacks = useRef({ onToken, onLoadError })

  useEffect(() => {
    callbacks.current = { onToken, onLoadError }
  }, [onToken, onLoadError])

  useEffect(() => {
    let widgetId: string | null = null
    let cancelled = false
    loadTurnstile()
      .then((turnstile) => {
        if (cancelled || !containerRef.current) return
        widgetId = turnstile.render(containerRef.current, {
          sitekey: siteKey,
          callback: (token) => callbacks.current.onToken(token),
          'expired-callback': () => callbacks.current.onToken(null),
          'error-callback': () => callbacks.current.onToken(null),
          theme: 'auto',
          size: 'flexible',
        })
      })
      .catch(() => {
        if (!cancelled) callbacks.current.onLoadError()
      })
    return () => {
      cancelled = true
      if (widgetId !== null) window.turnstile?.remove(widgetId)
    }
  }, [siteKey])

  return <div ref={containerRef} className="turnstile-widget" />
}

export default TurnstileWidget
