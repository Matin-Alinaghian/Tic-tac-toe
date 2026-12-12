import { useEffect, useState } from 'react';
import { api, type ReportReason } from '../lib/api';
import { useToasts } from './components';
import { Icon } from './icons';

const REASONS: Array<{ value: ReportReason; label: string }> = [
  { value: 'harassment', label: 'Harassment or threats' },
  { value: 'cheating', label: 'Cheating or match fixing' },
  { value: 'spam', label: 'Spam or advertising' },
  { value: 'offensive_name', label: 'Offensive name or skin' },
  { value: 'other', label: 'Something else' },
];

export function ReportDialog({
  open,
  username,
  displayName,
  token,
  onClose,
}: {
  open: boolean;
  username: string;
  displayName: string;
  token: string;
  onClose: () => void;
}) {
  const push = useToasts((s) => s.push);
  const [reason, setReason] = useState<ReportReason>('harassment');
  const [details, setDetails] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setReason('harassment');
    setDetails('');
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    try {
      await api.reportPlayer(username, reason, details, token);
      push({
        title: 'Report sent',
        body: `Thank you. We will review ${displayName}.`,
        tone: 'success',
      });
      onClose();
    } catch (error) {
      push({
        title: 'Report not sent',
        body: error instanceof Error ? error.message : 'Try again.',
        tone: 'error',
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="report-title"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <form onSubmit={submit} className="tta-panel w-full max-w-sm p-4">
        <div className="mb-2 flex items-start justify-between gap-2">
          <div>
            <h2 id="report-title" className="font-display text-base font-semibold">
              Report {displayName}
            </h2>
            <p className="mt-0.5 text-[0.7rem]" style={{ color: 'var(--textDim)' }}>
              Only the moderation team sees this. @{username} is not told.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close report form"
            className="rounded-lg p-1"
            style={{ color: 'var(--textDim)' }}
          >
            <Icon name="close" size={16} />
          </button>
        </div>

        <label htmlFor="report-reason" className="mb-1 block text-xs font-medium">
          Reason
        </label>
        <select
          id="report-reason"
          className="tta-input text-sm"
          value={reason}
          onChange={(event) => setReason(event.target.value as ReportReason)}
        >
          {REASONS.map((item) => (
            <option key={item.value} value={item.value}>
              {item.label}
            </option>
          ))}
        </select>

        <label htmlFor="report-details" className="mb-1 mt-3 block text-xs font-medium">
          Details <span style={{ color: 'var(--textDim)' }}>(optional)</span>
        </label>
        <textarea
          id="report-details"
          className="tta-input min-h-20 text-sm"
          maxLength={500}
          value={details}
          onChange={(event) => setDetails(event.target.value)}
          placeholder="What happened?"
        />
        <p className="mt-1 text-right text-[0.62rem]" style={{ color: 'var(--textDim)' }}>
          {details.length}/500
        </p>

        <div className="mt-3 flex justify-end gap-2">
          <button type="button" className="tta-btn tta-btn-ghost !py-1.5 text-xs" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="tta-btn tta-btn-primary !py-1.5 text-xs" disabled={busy}>
            <Icon name="flag" size={13} /> {busy ? 'Sending…' : 'Send report'}
          </button>
        </div>
      </form>
    </div>
  );
}
