import { type DragEvent, useRef, useState } from 'react'
import uploadIcon from '../../assets/icons/upload.svg'
import type { ScheduleItemInput } from '../../api/items'
import { formatTime, randomColor } from '../../lib/schedule'
import { type ImportResult, readScheduleImage } from '../../lib/scheduleImport'
import Modal, { ModalCloseButton } from '../Modal'
import TypeBadges from './TypeBadges'
import './ImportImageModal.css'

interface ImportImageModalProps {
  /** Signed-in users have Gemini read the image; guests have it read on their device. */
  signedIn: boolean
  /** Colors the schedule already uses, so imported items get different ones where possible. */
  usedColors: string[]
  /** Signed-in imports become a new schedule slot rather than joining the open schedule. */
  intoNewSchedule: boolean
  onClose: () => void
  /** Add the confirmed items; errors propagate so this dialog can show them. */
  onImport: (items: ScheduleItemInput[]) => Promise<void>
}

const ACCEPTED_TYPES = ['image/jpeg', 'image/png']
const MAX_BYTES = 15 * 1024 * 1024

type Step =
  | { kind: 'pick' }
  | { kind: 'reading'; message: string }
  | { kind: 'review'; result: ImportResult; selected: boolean[] }

/** Upload a picture of a class schedule, check the classes read from it, then add the ones that are right. */
function ImportImageModal({ signedIn, usedColors, intoNewSchedule, onClose, onImport }: ImportImageModalProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [dragging, setDragging] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [step, setStep] = useState<Step>({ kind: 'pick' })
  const [saving, setSaving] = useState(false)

  async function handleFile(file: File | undefined) {
    if (!file) return
    if (!ACCEPTED_TYPES.includes(file.type)) return setError('Only JPG or PNG images are supported.')
    if (file.size > MAX_BYTES) return setError('That image is larger than 15 MB.')
    setError(null)
    setStep({ kind: 'reading', message: 'Preparing your image…' })
    try {
      const result = await readScheduleImage(file, signedIn, (message) => setStep({ kind: 'reading', message }))
      setStep({ kind: 'review', result, selected: result.items.map(() => true) })
    } catch (err) {
      setError((err as Error).message || 'That image could not be read.')
      setStep({ kind: 'pick' })
    }
  }

  function handleDrop(e: DragEvent) {
    e.preventDefault()
    setDragging(false)
    handleFile(e.dataTransfer.files[0])
  }

  async function handleAdd(result: ImportResult, selected: boolean[]) {
    // A new schedule starts empty, so only colors picked within this import need to differ.
    const colors = intoNewSchedule ? [] : [...usedColors]
    const items = result.items
      .filter((_, i) => selected[i])
      .map((item) => {
        const color = randomColor(colors)
        colors.push(color)
        return { ...item, color }
      })
    setSaving(true)
    setError(null)
    try {
      await onImport(items)
    } catch (err) {
      setError((err as Error).message)
      setSaving(false)
    }
  }

  const reading = step.kind === 'reading'

  return (
    <Modal onClose={reading || saving ? () => undefined : onClose} labelledBy="import-image-title" width={576}>
      <div className="modal-header">
        <div>
          <h2 id="import-image-title" className="modal-title">
            Import Schedule from Image
          </h2>
          <p className="modal-subtitle">
            {step.kind === 'review' ? 'Check the classes we found, then add them' : 'Upload a JPG or PNG of your class schedule'}
          </p>
        </div>
        {!reading && !saving && <ModalCloseButton onClick={onClose} />}
      </div>

      <div className="modal-body">
        {step.kind === 'pick' && (
          <>
            <div
              className={`dropzone${dragging ? ' dragging' : ''}`}
              role="button"
              tabIndex={0}
              onClick={() => inputRef.current?.click()}
              onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && inputRef.current?.click()}
              onDragOver={(e) => {
                e.preventDefault()
                setDragging(true)
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={handleDrop}
            >
              <div className="dropzone-icon">
                <img src={uploadIcon} alt="" width={27.986} height={27.986} />
              </div>
              <div className="dropzone-text">
                <strong>Drag &amp; drop your schedule image</strong>
                <span>or click to browse files</span>
              </div>
              <span className="btn btn-primary">Browse Files</span>
              <span className="dropzone-hint">JPG or PNG · Max 15 MB</span>
              {error && <span className="form-error">{error}</span>}
              <input
                ref={inputRef}
                type="file"
                accept={ACCEPTED_TYPES.join(',')}
                hidden
                onChange={(e) => {
                  handleFile(e.target.files?.[0])
                  e.target.value = ''
                }}
              />
            </div>
            <p className="import-privacy">
              {signedIn
                ? 'Your image is sent to Google Gemini to read it, then discarded. If Gemini is busy, it is read on this device instead.'
                : 'Your image is read on this device and never uploaded. Sign in for more accurate reading with Google Gemini.'}
            </p>
          </>
        )}

        {step.kind === 'reading' && (
          <div className="import-reading" role="status">
            <span className="import-spinner" aria-hidden="true" />
            <p>{step.message}</p>
          </div>
        )}

        {step.kind === 'review' && (
          <ReviewList
            result={step.result}
            selected={step.selected}
            disabled={saving}
            intoNewSchedule={intoNewSchedule}
            onToggle={(index) =>
              setStep({ ...step, selected: step.selected.map((value, i) => (i === index ? !value : value)) })
            }
          />
        )}
        {step.kind === 'review' && error && <p className="form-error">{error}</p>}
      </div>

      {step.kind === 'review' && (
        <div className="modal-actions">
          <button
            type="button"
            className="btn btn-outline btn-subtle"
            disabled={saving}
            onClick={() => {
              setError(null)
              setStep({ kind: 'pick' })
            }}
          >
            Try Another Image
          </button>
          {step.result.items.length > 0 && (
            <button
              type="button"
              className="btn btn-primary"
              disabled={saving || !step.selected.some(Boolean)}
              onClick={() => handleAdd(step.result, step.selected)}
            >
              {saving ? 'Adding…' : addLabel(step.selected.filter(Boolean).length)}
            </button>
          )}
        </div>
      )}
    </Modal>
  )
}

function addLabel(count: number) {
  return count === 0 ? 'Add Items' : `Add ${count} Item${count === 1 ? '' : 's'}`
}

interface ReviewListProps {
  result: ImportResult
  selected: boolean[]
  disabled: boolean
  intoNewSchedule: boolean
  onToggle: (index: number) => void
}

function ReviewList({ result, selected, disabled, intoNewSchedule, onToggle }: ReviewListProps) {
  return (
    <div className="import-review">
      {result.source === 'device' && (
        <p className="import-note">
          {result.fallbackReason} This image was read on your device, which is less accurate, so please check each class
          carefully.
        </p>
      )}
      {result.items.length === 0 ? (
        <p className="empty-state">
          No classes were found in this image. Try a clearer screenshot, or add your classes with Add Item.
        </p>
      ) : (
        <>
          <ul className="import-list">
            {result.items.map((item, index) => (
              <li key={index}>
                <label className={`import-row${selected[index] ? '' : ' import-row-off'}`}>
                  <input type="checkbox" checked={selected[index]} disabled={disabled} onChange={() => onToggle(index)} />
                  <span className="import-row-text">
                    <span className="import-row-title">
                      <strong>{item.title}</strong>
                      <TypeBadges types={item.types} />
                    </span>
                    <span className="import-row-meta">
                      {item.days.join(', ')} · {formatTime(item.start_time)} – {formatTime(item.end_time)}
                      {item.location ? ` · ${item.location}` : ''}
                      {item.instructor ? ` · ${item.instructor}` : ''}
                    </span>
                  </span>
                </label>
              </li>
            ))}
          </ul>
          <p className="import-hint">
            {intoNewSchedule
              ? 'These will be saved as a new schedule, which then opens. '
              : ''}
            Untick anything that's wrong. You can edit any class after adding it.
          </p>
        </>
      )}
    </div>
  )
}

export default ImportImageModal
