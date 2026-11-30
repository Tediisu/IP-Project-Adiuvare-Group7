import { useEffect, useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router'
import calendarIcon from '../assets/icons/logo-calendar-sm.svg'
import moonIcon from '../assets/icons/moon-sm.svg'
import syncIcon from '../assets/icons/sync.svg'
import {
  createItem,
  deleteAllItems,
  deleteItem,
  listItems,
  type ScheduleItem,
  type ScheduleItemInput,
  updateItem,
} from '../api/items'
import AuthModal from '../components/AuthModal'
import ConfirmModal from '../components/dashboard/ConfirmModal'
import GoogleCalendarModal from '../components/dashboard/GoogleCalendarModal'
import GridSettingsModal from '../components/dashboard/GridSettingsModal'
import ImportImageModal from '../components/dashboard/ImportImageModal'
import ItemFormModal from '../components/dashboard/ItemFormModal'
import ManageSchedulesModal from '../components/dashboard/ManageSchedulesModal'
import ScheduleGrid from '../components/dashboard/ScheduleGrid'
import type { AppState } from '../api/state'
import { fitToItems, itemHourRange, parseGridSettings, useGridSettings } from '../hooks/useGridSettings'
import { useScheduleTitle } from '../hooks/useScheduleTitle'
import { useSyncedState } from '../hooks/useSyncedState'
import { useTheme } from '../hooks/useTheme'
import { type Day, describeOverlap, findConflicts } from '../lib/schedule'
import { ApiError } from '../api/client'
import { createSchedule, listSchedules } from '../api/schedules'
import SchedulesModal from '../components/dashboard/SchedulesModal'
import {
  clearScheduleCache,
  clearSession,
  getSession,
  initials,
  startGoogleSession,
  startGuestSession,
} from '../lib/session'
import './DashboardPage.css'

type Dialog =
  | { kind: 'add'; preset?: { day: Day; start: number } }
  | { kind: 'edit'; item: ScheduleItem }
  | { kind: 'manage' }
  | { kind: 'settings' }
  | { kind: 'import' }
  | { kind: 'new' }
  | { kind: 'deleteAll' }
  | { kind: 'gcal' }
  | { kind: 'account' }
  | { kind: 'schedules' }
  | { kind: 'full'; action: 'new' | 'import'; max: number }

function DashboardPage() {
  const [session, setSession] = useState(getSession)
  const [authChecked, setAuthChecked] = useState(false)
  const [items, setItems] = useState<ScheduleItem[]>([])
  const [error, setError] = useState<string | null>(null)
  const [dialog, setDialog] = useState<Dialog | null>(null)
  const [settings, setSettings] = useGridSettings()
  const [scheduleTitle, renameSchedule] = useScheduleTitle()
  const { theme, setTheme, toggleTheme } = useTheme()
  const [loggingOut, setLoggingOut] = useState(false)
  const navigate = useNavigate()

  // Save the dashboard's state on the server and restore it, so it follows the user to other devices.
  // The server's copy always wins: anything it lacks falls back to the default rather than the browser's
  // cached value, which may belong to whoever used this browser before (e.g. a guest who then signed in).
  const { saveNow, discardPending } = useSyncedState({ gridSettings: settings, scheduleTitle, theme }, (saved: AppState) => {
    setSettings(parseGridSettings(saved.gridSettings))
    renameSchedule(typeof saved.scheduleTitle === 'string' ? saved.scheduleTitle : '')
    if (saved.theme === 'light' || saved.theme === 'dark') setTheme(saved.theme)
  })

  useEffect(() => {
    listItems()
      .then(setItems)
      .catch((err: Error) => {
        if (err instanceof ApiError && err.status === 401) {
          // No verified guest session or sign-in on the server (e.g. a guest from before guest
          // sessions needed the security check): start again from the landing page.
          clearSession()
          navigate('/?signin=expired', { replace: true })
          return
        }
        setError(err.message)
      })
    fetch('/api/auth/google/status')
      .then((response) => response.json())
      .then((status: { authenticated: boolean; name?: string; email?: string }) => {
        if (status.authenticated && status.name) {
          setSession(startGoogleSession(status.name, status.email))
        } else if (getSession()?.guest === false) {
          // The Google session ended on the server; sign in again rather than show someone else's view.
          clearSession()
          setSession(null)
        }
      })
      .catch(() => undefined)
      .finally(() => setAuthChecked(true))
    // `navigate` keeps the same identity, so this still runs once, on load.
  }, [navigate])


  // On a new device there is no local session yet, so wait for the server before deciding.
  if (!session) return authChecked ? <Navigate to="/" replace /> : null

  const conflicts = findConflicts(items)
  // `settings` keeps the hours the user chose; the grid widens past them only while a class needs it,
  // so moving that class back returns the grid to the chosen hours.
  const gridSettings = fitToItems(settings, items)

  const close = () => setDialog(null)

  async function handleLogout() {
    setLoggingOut(true)
    // Save first: once signed out, the server would store these changes for a guest instead of this account.
    await saveNow()
    try {
      await fetch('/api/auth/google/logout', { method: 'POST' })
    } catch {
      // Still clear the local session; the server session expires on its own.
    }
    clearSession()
    navigate('/', { replace: true })
  }

  /** Save the open schedule, have the server switch to another (or a new) one, then load it fresh. */
  async function switchSchedule(change: () => Promise<unknown>, fill?: () => Promise<void>) {
    await saveNow()
    // Errors propagate so the dialog can show them; the open schedule stays as it was.
    await change()
    // From here the server saves into the newly opened schedule, so nothing from this one may follow it.
    discardPending()
    clearScheduleCache()
    try {
      // e.g. imported classes, which now go into the newly opened schedule
      await fill?.()
    } finally {
      // Load the new schedule even if filling it stopped partway, since the server already switched to it.
      window.location.reload()
    }
  }

  /** Whether a signed-in user has a free schedule slot; shows the "slots full" notice when not. */
  async function hasFreeSlot(action: 'new' | 'import'): Promise<boolean> {
    try {
      const { schedules, max } = await listSchedules()
      if (schedules.length < max) return true
      setDialog({ kind: 'full', action, max })
      return false
    } catch (err) {
      setError((err as Error).message)
      return false
    }
  }

  async function handleNew() {
    // Guests have a single schedule, so "New" clears it (after confirming).
    if (session?.guest) return setDialog({ kind: 'new' })
    if (!(await hasFreeSlot('new'))) return
    try {
      await switchSchedule(createSchedule)
    } catch (err) {
      setError((err as Error).message)
    }
  }

  async function handleOpenImport() {
    // Signed-in imports go into a new slot, so check there is one before the image is read.
    if (session?.guest || (await hasFreeSlot('import'))) setDialog({ kind: 'import' })
  }

  async function run(action: () => Promise<void>) {
    setError(null)
    try {
      await action()
    } catch (err) {
      setError((err as Error).message)
    }
  }

  async function handleSave(input: ScheduleItemInput, existing?: ScheduleItem) {
    // Errors propagate so the form can show them inline.
    if (existing) {
      const updated = await updateItem(existing.id, input)
      setItems((prev) => prev.map((i) => (i.id === updated.id ? updated : i)))
    } else {
      const created = await createItem(input)
      setItems((prev) => [...prev, created])
    }
    close()
  }

  function handleDelete(item: ScheduleItem) {
    run(async () => {
      await deleteItem(item.id)
      setItems((prev) => prev.filter((i) => i.id !== item.id))
    })
  }

  function handleClearAll() {
    run(async () => {
      await deleteAllItems()
      setItems([])
      close()
    })
  }

  function handleSaveAs() {
    const blob = new Blob([JSON.stringify(items, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'schedule.json'
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="dashboard">
      <header className="dashboard-header">
        <div className="brand-lockup">
          <div className="brand-mark">
            <img src={calendarIcon} alt="" width={21.997} height={21.997} />
          </div>
          <span>Adiuvare</span>
        </div>
        <div className="dashboard-actions">
          <div className="user-chip">
            <span className="status-dot" />
            <span className="avatar">{initials(session.name)}</span>
            <span className="user-name">{session.name}</span>
          </div>
          <button type="button" className="icon-button" aria-label="Toggle dark mode" onClick={toggleTheme}>
            <img className="invert-dark" src={moonIcon} alt="" width={20} height={20} />
          </button>
          {session.guest ? (
            <button type="button" className="btn btn-primary dashboard-account" onClick={() => setDialog({ kind: 'account' })}>
              Account
            </button>
          ) : (
            <button type="button" className="btn btn-primary dashboard-account" onClick={handleLogout} disabled={loggingOut}>
              {loggingOut ? 'Logging out…' : 'Logout'}
            </button>
          )}
        </div>
      </header>

      <main className="dashboard-main">
        <nav className="dashboard-sidebar" aria-label="Schedule actions">
          <button type="button" className="sidebar-btn" onClick={() => setDialog({ kind: 'add' })}>
            Add Item
          </button>
          <button type="button" className="sidebar-btn sidebar-btn-danger" onClick={() => setDialog({ kind: 'manage' })}>
            Delete
          </button>
          <hr />
          <button type="button" className="sidebar-btn" onClick={handleOpenImport}>
            Import
          </button>
          <button type="button" className="sidebar-btn" onClick={handleSaveAs}>
            Save As
          </button>
          <button type="button" className="sidebar-btn" onClick={() => window.print()}>
            Print
          </button>
          <button type="button" className="sidebar-btn" onClick={handleNew}>
            New
          </button>
          {!session.guest && (
            <button type="button" className="sidebar-btn" onClick={() => setDialog({ kind: 'schedules' })}>
              Schedules
            </button>
          )}
          <hr />
          <button type="button" className="sidebar-btn sidebar-btn-sync" onClick={() => setDialog({ kind: 'gcal' })}>
            <img src={syncIcon} alt="" width={12.986} height={12.986} />
            Sync GCal
          </button>
        </nav>

        <div className="dashboard-content">
          {error && <p className="form-error dashboard-error">{error}</p>}
          {conflicts.length > 0 && (
            <div className="conflict-warning dashboard-conflicts" role="alert">
              <strong>
                ⚠ {conflicts.length === 1 ? 'Two classes overlap' : `${conflicts.length} schedule conflicts`}
              </strong>
              <ul>
                {conflicts.map((c) => (
                  <li key={`${c.a.id}-${c.b.id}`}>
                    <button type="button" className="conflict-link" onClick={() => setDialog({ kind: 'edit', item: c.a })}>
                      {c.a.title}
                    </button>{' '}
                    and{' '}
                    <button type="button" className="conflict-link" onClick={() => setDialog({ kind: 'edit', item: c.b })}>
                      {c.b.title}
                    </button>{' '}
                    — {describeOverlap(c)}
                  </li>
                ))}
              </ul>
            </div>
          )}
          <ScheduleGrid
            items={items}
            settings={gridSettings}
            onOpenSettings={() => setDialog({ kind: 'settings' })}
            onSelectItem={(item) => setDialog({ kind: 'edit', item })}
            onSelectSlot={(day, start) => setDialog({ kind: 'add', preset: { day, start } })}
            title={scheduleTitle}
            onRenameTitle={renameSchedule}
          />
        </div>
      </main>

      <Link to="/" className="back-to-landing">
        ← Back to Landing
      </Link>

      {dialog?.kind === 'add' && (
        <ItemFormModal
          preset={dialog.preset}
          otherItems={items}
          onClose={close}
          onSubmit={(input) => handleSave(input)}
        />
      )}
      {dialog?.kind === 'edit' && (
        <ItemFormModal
          item={dialog.item}
          otherItems={items.filter((i) => i.id !== dialog.item.id)}
          onClose={close}
          onSubmit={(input) => handleSave(input, dialog.item)}
          onDelete={async () => {
            // Errors propagate so the form can show them inline.
            await deleteItem(dialog.item.id)
            setItems((prev) => prev.filter((i) => i.id !== dialog.item.id))
            close()
          }}
        />
      )}
      {dialog?.kind === 'manage' && (
        <ManageSchedulesModal
          items={items}
          onClose={close}
          onEdit={(item) => setDialog({ kind: 'edit', item })}
          onDelete={handleDelete}
          onDeleteAll={() => setDialog({ kind: 'deleteAll' })}
        />
      )}
      {dialog?.kind === 'settings' && (
        <GridSettingsModal
          settings={settings}
          itemRange={itemHourRange(items)}
          onClose={close}
          onSave={(next) => {
            setSettings(next)
            close()
          }}
        />
      )}
      {dialog?.kind === 'import' && (
        <ImportImageModal
          signedIn={!session.guest}
          usedColors={items.map((i) => i.color)}
          onClose={close}
          intoNewSchedule={!session.guest}
          onImport={async (inputs) => {
            if (!session.guest) {
              // Signed in: the classes become a new schedule slot, which then opens.
              await switchSchedule(createSchedule, async () => {
                for (const input of inputs) await createItem(input)
              })
              return
            }
            // Guests have one schedule: add to it, one at a time, so whatever was added before an
            // error (e.g. the item limit) stays on the grid.
            for (const input of inputs) {
              const created = await createItem(input)
              setItems((prev) => [...prev, created])
            }
            close()
          }}
        />
      )}
      {dialog?.kind === 'full' && (
        <ConfirmModal
          title="All Schedule Slots Are Full"
          message={`You already have ${dialog.max} saved schedules. Delete one in Schedules to make room${
            dialog.action === 'import' ? ' for the imported schedule' : ' for a new one'
          }.`}
          confirmLabel="Open Schedules"
          tone="primary"
          cancelLabel="Close"
          onConfirm={() => setDialog({ kind: 'schedules' })}
          onClose={close}
        />
      )}
      {dialog?.kind === 'new' && (
        <ConfirmModal
          title="Start New Schedule?"
          message="This will clear all current events. This action cannot be undone."
          confirmLabel="Clear All"
          onConfirm={handleClearAll}
          onClose={close}
        />
      )}
      {dialog?.kind === 'deleteAll' && (
        <ConfirmModal
          title="Delete All Schedules?"
          message="This will remove every item from your schedule. This action cannot be undone."
          confirmLabel="Delete All"
          onConfirm={handleClearAll}
          onClose={close}
        />
      )}
      {dialog?.kind === 'gcal' && (
        <GoogleCalendarModal
          signedIn={!session.guest}
          items={items}
          onClose={close}
          onConfirm={async (entries) => {
            await run(async () => {
              const response = await fetch('/api/google-calendar/import', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  entries: entries.map((entry) => ({
                    ...entry,
                    timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
                  })),
                }),
              })
              const body = await response.json().catch(() => ({}))
              if (!response.ok) {
                throw new Error(typeof body.detail === 'string' ? body.detail : 'Google Calendar import failed')
              }
              close()
            })
          }}
        />
      )}
      {dialog?.kind === 'schedules' && (
        <SchedulesModal onClose={close} onSwitch={switchSchedule} />
      )}
      {dialog?.kind === 'account' && (
        <AuthModal
          onClose={close}
          onGuest={() => {
            setSession(startGuestSession())
            close()
          }}
        />
      )}
    </div>
  )
}

export default DashboardPage
