import Modal from '../Modal'

interface ConfirmModalProps {
  title: string
  message: string
  confirmLabel: string
  onConfirm: () => void
  onClose: () => void
  /** "danger" (default) for destructive actions; "primary" for a plain next step, such as in a notice. */
  tone?: 'danger' | 'primary'
  cancelLabel?: string
}

function ConfirmModal({ title, message, confirmLabel, onConfirm, onClose, tone = 'danger', cancelLabel = 'Cancel' }: ConfirmModalProps) {
  return (
    <Modal onClose={onClose} labelledBy="confirm-modal-title" width={384} className="modal-compact">
      <h2 id="confirm-modal-title" className="modal-title">
        {title}
      </h2>
      <p className="confirm-message">{message}</p>
      <div className="modal-actions">
        <button type="button" className="btn btn-outline btn-subtle" onClick={onClose}>
          {cancelLabel}
        </button>
        <button type="button" className={`btn ${tone === 'danger' ? 'btn-danger' : 'btn-primary'}`} onClick={onConfirm}>
          {confirmLabel}
        </button>
      </div>
    </Modal>
  )
}

export default ConfirmModal
