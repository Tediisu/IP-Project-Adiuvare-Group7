import { useEffect, useState } from 'react'
import { createSchedule, deleteSchedules, listSchedules, openSchedule, type ScheduleList } from '../../api/schedules'
import Modal, { ModalCloseButton } from '../Modal'
import './SchedulesModal.css'

interface SchedulesModalProps {
  onClose: () => void
  /** Run a change that makes the server open a different schedule, then show that schedule. */
  onSwitch: (change: () => Promise<unknown>) => Promise<void>
}

/**
 * The signed-in user's saved schedules as a 5 × 2 grid: filled slots, then a "+" for the next free one.
 * "Edit" turns clicks into selection, so schedules can be deleted without a delete button on every box.
 */
function SchedulesModal({ onClose, onSwitch }: SchedulesModalProps) {
  const [list, setList] = useState<ScheduleList | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [editing, setEditing] = useState(false)
  const [selected, setSelected] = useState<Set<number>>(new Set())
  const [confirming, setConfirming] = useState(false)

  useEffect(() => {
    listSchedules()
      .then(setList)
      .catch((err: Error) => setError(err.message))
  }, [])

  async function run(action: () => Promise<void>) {
    setBusy(true)
    setError(null)
    try {
      await action()
    } catch (err) {
      setError((err as Error).message)
    }
    setBusy(false)
  }

  function stopEditing() {
    setEditing(false)
    setSelected(new Set())
    setConfirming(false)
  }

  function toggle(id: number) {
    setConfirming(false)
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  function handleDelete(current: ScheduleList) {
    const ids = [...selected]
    run(async () => {
      if (ids.includes(current.active_id)) {
        // The open schedule is going away, so the dashboard has to load whichever one opens instead.
        await onSwitch(() => deleteSchedules(ids))
      } else {
        setList(await deleteSchedules(ids))
        stopEditing()
      }
    })
  }

  const count = list?.schedules.length ?? 0
  const includesOpen = list !== null && selected.has(list.active_id)

  return (
    <Modal onClose={onClose} labelledBy="schedules-title" width={640}>
      <div className="modal-header">
        <div>
          <h2 id="schedules-title" className="modal-title">
            My Schedules
          </h2>
          <p className="modal-subtitle">
            {!list
              ? 'Loading…'
              : editing
                ? 'Select the schedules to delete'
                : `${count} of ${list.max} saved · Click one to open it`}
          </p>
        </div>
        <div className="schedules-header-actions">
          {list && count > 0 && (
            <button
              type="button"
              className="schedules-edit"
              disabled={busy}
              onClick={() => (editing ? stopEditing() : setEditing(true))}
            >
              {editing ? 'Done' : 'Edit'}
            </button>
          )}
          <ModalCloseButton onClick={onClose} />
        </div>
      </div>

      <div className="schedules-body">
        {error && <p className="form-error">{error}</p>}
        {list && (
          <div className={`schedules-grid${editing ? ' schedules-grid-editing' : ''}`}>
            {list.schedules.map((schedule) => {
              const active = schedule.id === list.active_id
              const isSelected = selected.has(schedule.id)
              return (
                <button
                  key={schedule.id}
                  type="button"
                  className={`saved-slot${active ? ' saved-slot-active' : ''}${isSelected ? ' saved-slot-selected' : ''}`}
                  aria-current={active ? 'true' : undefined}
                  aria-pressed={editing ? isSelected : undefined}
                  disabled={busy}
                  onClick={() => {
                    if (editing) toggle(schedule.id)
                    else if (active) onClose()
                    else run(() => onSwitch(() => openSchedule(schedule.id)))
                  }}
                >
                  {editing && <span className="saved-slot-check" aria-hidden="true" />}
                  <span className="saved-slot-title">{schedule.title}</span>
                  <span className="saved-slot-meta">
                    {schedule.item_count} {schedule.item_count === 1 ? 'item' : 'items'}
                  </span>
                  {active && !editing && <span className="saved-slot-badge">Open</span>}
                </button>
              )
            })}
            {!editing && count < list.max && (
              <button
                type="button"
                className="saved-slot saved-slot-new"
                aria-label="New schedule"
                disabled={busy}
                onClick={() => run(() => onSwitch(createSchedule))}
              >
                <span aria-hidden="true">+</span>
              </button>
            )}
          </div>
        )}
      </div>

      {list && editing && (
        <div className="schedules-footer">
          {confirming ? (
            <>
              <p className="schedules-footer-text">
                Delete {selected.size} schedule{selected.size === 1 ? '' : 's'} and all {selected.size === 1 ? 'its' : 'their'}{' '}
                items?{includesOpen && ' This includes the one you have open.'} This can't be undone.
              </p>
              <div className="schedules-footer-actions">
                <button type="button" className="btn btn-outline btn-sm" disabled={busy} onClick={() => setConfirming(false)}>
                  Cancel
                </button>
                <button type="button" className="btn btn-danger btn-sm" disabled={busy} onClick={() => handleDelete(list)}>
                  {busy ? 'Deleting…' : 'Delete'}
                </button>
              </div>
            </>
          ) : (
            <>
              <p className="schedules-footer-text">
                {selected.size === 0 ? 'None selected' : `${selected.size} selected`}
              </p>
              <button
                type="button"
                className="btn btn-danger btn-sm"
                disabled={selected.size === 0}
                onClick={() => setConfirming(true)}
              >
                Delete
              </button>
            </>
          )}
        </div>
      )}
    </Modal>
  )
}

export default SchedulesModal
