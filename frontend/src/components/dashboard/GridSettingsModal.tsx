import { useState } from 'react'
import type { GridSettings } from '../../hooks/useGridSettings'
import { formatMinutes, type WeekStart } from '../../lib/schedule'
import Modal, { ModalCloseButton } from '../Modal'
import './GridSettingsModal.css'

interface GridSettingsModalProps {
  settings: GridSettings
  /** Hours the saved items cover; the grid shows at least these, whatever hours are chosen. */
  itemRange: { start: number; end: number } | null
  onClose: () => void
  onSave: (settings: GridSettings) => void
}

const INTERVALS: [GridSettings['interval'], string][] = [
  [15, '15 min'],
  [30, '30 min'],
  [60, '1 hr'],
]
const WEEK_STARTS: WeekStart[] = ['Mon', 'Sun', 'Sat']
const WEEKEND_OPTIONS: [boolean, string][] = [
  [false, 'Auto'],
  [true, 'Show'],
]

function GridSettingsModal({ settings, itemRange, onClose, onSave }: GridSettingsModalProps) {
  const [draft, setDraft] = useState(settings)
  // Only mention the classes when they actually stretch the grid past the chosen hours.
  const stretched = itemRange !== null && (itemRange.start < draft.startHour || itemRange.end > draft.endHour)

  return (
    <Modal onClose={onClose} labelledBy="grid-settings-title" width={384} className="modal-compact">
      <ModalCloseButton onClick={onClose} />
      <h2 id="grid-settings-title" className="modal-title">
        Grid Settings
      </h2>

      <div className="grid-settings-fields">
        <RangeField
          label={`Start Hour (${formatMinutes(draft.startHour * 60)})`}
          min={0}
          max={11}
          value={draft.startHour}
          ticks={['12 AM', '6 AM', '11 AM']}
          onChange={(startHour) => setDraft({ ...draft, startHour })}
        />
        <RangeField
          label={`End Hour (${formatMinutes(draft.endHour * 60)})`}
          min={12}
          max={24}
          value={draft.endHour}
          ticks={['12 PM', '6 PM', '12 AM']}
          onChange={(endHour) => setDraft({ ...draft, endHour })}
        />
        {stretched && itemRange && (
          <p className="grid-settings-hint">
            Your classes run {formatMinutes(itemRange.start * 60)} – {formatMinutes(itemRange.end * 60)}, so the grid
            stretches to fit them and returns to these hours once they no longer need it.
          </p>
        )}

        <div className="field">
          <span className="field-label">Time Interval</span>
          <div className="segmented">
            {INTERVALS.map(([value, text]) => (
              <button
                key={value}
                type="button"
                className={`chip${draft.interval === value ? ' selected' : ''}`}
                aria-pressed={draft.interval === value}
                onClick={() => setDraft({ ...draft, interval: value })}
              >
                {text}
              </button>
            ))}
          </div>
        </div>

        <div className="field">
          <span className="field-label">Week Starts On</span>
          <div className="segmented">
            {WEEK_STARTS.map((day) => (
              <button
                key={day}
                type="button"
                className={`chip${draft.weekStart === day ? ' selected' : ''}`}
                aria-pressed={draft.weekStart === day}
                onClick={() => setDraft({ ...draft, weekStart: day })}
              >
                {day}
              </button>
            ))}
          </div>
        </div>

        <div className="field">
          <span className="field-label">Weekends</span>
          <div className="segmented">
            {WEEKEND_OPTIONS.map(([value, text]) => (
              <button
                key={text}
                type="button"
                className={`chip${draft.showWeekends === value ? ' selected' : ''}`}
                aria-pressed={draft.showWeekends === value}
                onClick={() => setDraft({ ...draft, showWeekends: value })}
              >
                {text}
              </button>
            ))}
          </div>
          {!draft.showWeekends && (
            <p className="grid-settings-hint">Saturday and Sunday appear only when a class meets on them.</p>
          )}
        </div>
      </div>

      <div className="modal-actions">
        <button type="button" className="btn btn-outline btn-subtle" onClick={onClose}>
          Cancel
        </button>
        <button type="button" className="btn btn-primary" onClick={() => onSave(draft)}>
          Save
        </button>
      </div>
    </Modal>
  )
}

interface RangeFieldProps {
  label: string
  min: number
  max: number
  value: number
  ticks: string[]
  onChange: (value: number) => void
}

function RangeField({ label, min, max, value, ticks, onChange }: RangeFieldProps) {
  return (
    <label className="field">
      <span className="field-label">{label}</span>
      <input
        className="range"
        type="range"
        min={min}
        max={max}
        step={1}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
      />
      <span className="range-ticks">
        {ticks.map((t) => (
          <span key={t}>{t}</span>
        ))}
      </span>
    </label>
  )
}

export default GridSettingsModal
