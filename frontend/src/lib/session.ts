import { GRID_SETTINGS_KEY } from '../hooks/useGridSettings'
import { SCHEDULE_TITLE_KEY } from '../hooks/useScheduleTitle'

// Client-side session until real authentication exists.
export interface Session {
  name: string
  guest: boolean
  email?: string
}

const STORAGE_KEY = 'session'

export function getSession(): Session | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    return raw ? (JSON.parse(raw) as Session) : null
  } catch {
    return null
  }
}

export function startGuestSession(): Session {
  const session = { name: 'Guest', guest: true }
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(session))
  } catch {
    // storage unavailable; the session still works for this page load
  }
  return session
}

export function startGoogleSession(name: string, email?: string): Session {
  const session = { name, email, guest: false }
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(session))
  } catch {
    // storage unavailable; the session still works for this page load
  }
  return session
}

/**
 * Forget the signed-in user in this browser, including their cached schedule title and grid settings,
 * so the next person on a shared computer doesn't see them. Their copy stays saved on the server.
 */
export function clearSession() {
  try {
    localStorage.removeItem(STORAGE_KEY)
  } catch {
    // storage unavailable
  }
  clearScheduleCache()
}

/** Forget this browser's cached copy of the open schedule's title and grid settings. */
export function clearScheduleCache() {
  try {
    localStorage.removeItem(GRID_SETTINGS_KEY)
    localStorage.removeItem(SCHEDULE_TITLE_KEY)
  } catch {
    // storage unavailable
  }
}

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join('')
}
