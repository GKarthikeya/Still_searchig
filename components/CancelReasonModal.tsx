import React, { useState, useEffect } from 'react';

export const USER_ORDER_CANCEL_REASONS = [
  'Changed my mind',
  'Ordered by mistake',
  'Found a better alternative',
  'Delivery timeline is too long',
  'Need to change delivery address or items',
  'Other',
];

export const USER_PROJECT_CANCEL_REASONS = [
  'Project topic or idea changed',
  'Submission deadline changed',
  'Already arranged another build',
  'Submitted by mistake',
  'Other',
];

export const ADMIN_ORDER_CANCEL_REASONS = [
  'Customer requested cancellation',
  'Item out of stock',
  'Unable to reach customer',
  'Delivery location unavailable',
  'Duplicate order',
  'Other',
];

export const ADMIN_PROJECT_CANCEL_REASONS = [
  'Student requested cancellation',
  'Unable to reach student',
  'Timeline too tight',
  'Requirements not feasible',
  'Duplicate request',
  'Other',
];

interface CancelReasonModalProps {
  isOpen: boolean;
  title: string;
  subtitle: string;
  reasons: string[];
  confirmLabel?: string;
  keepLabel?: string;
  onClose: () => void;
  onConfirm: (reason: string) => Promise<void>;
}

const MAX_REASON_LEN = 500;

export const CancelReasonModal: React.FC<CancelReasonModalProps> = ({
  isOpen,
  title,
  subtitle,
  reasons,
  confirmLabel = 'Confirm Cancellation',
  keepLabel = 'Keep It',
  onClose,
  onConfirm,
}) => {
  const [selectedReason, setSelectedReason] = useState<string>('');
  const [customDetail, setCustomDetail] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setSelectedReason('');
      setCustomDetail('');
      setError(null);
      setSubmitting(false);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, submitting, onClose]);

  if (!isOpen) return null;

  const isOther = selectedReason === 'Other';
  const combinedReason = isOther
    ? customDetail.trim()
    : customDetail.trim()
      ? `${selectedReason} — ${customDetail.trim()}`
      : selectedReason;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!selectedReason) {
      setError('Please select a reason for cancellation.');
      return;
    }

    if (isOther && customDetail.trim().length < 3) {
      setError('Please enter your reason for cancellation (at least 3 characters).');
      return;
    }

    const finalReason = combinedReason.slice(0, MAX_REASON_LEN);
    if (finalReason.length < 3) {
      setError('Please provide a valid cancellation reason.');
      return;
    }

    setSubmitting(true);
    try {
      await onConfirm(finalReason);
      onClose();
    } catch (err) {
      console.error('Cancellation failed:', err);
      setError(
        err instanceof Error && err.message && !err.message.trim().startsWith('{')
          ? err.message
          : 'Could not complete cancellation. Please try again.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-slate-900/45 backdrop-blur-sm animate-fade-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="cancel-modal-title"
      onClick={() => {
        if (!submitting) onClose();
      }}
    >
      <div
        className="w-full max-w-md max-h-[90dvh] overflow-y-auto bg-white/95 backdrop-blur-xl rounded-2xl border border-slate-200/90 shadow-2xl p-5 sm:p-6 animate-panel-enter"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 mb-4">
          <div className="min-w-0">
            <h2 id="cancel-modal-title" className="text-lg font-bold text-slate-900 leading-tight">
              {title}
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 mt-1 leading-relaxed">{subtitle}</p>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="Close cancellation dialog"
            className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 flex items-center justify-center transition-colors shrink-0 disabled:opacity-50"
          >
            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-4 h-4">
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <fieldset className="space-y-2" disabled={submitting}>
            <legend className="text-xs font-bold text-slate-700 uppercase tracking-wide mb-2">
              Reason for Cancellation
            </legend>
            {reasons.map((reason) => {
              const checked = selectedReason === reason;
              return (
                <label
                  key={reason}
                  className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl border cursor-pointer transition-all text-sm ${
                    checked
                      ? 'border-red-500 bg-red-50/70 text-slate-900 font-semibold shadow-sm'
                      : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
                  }`}
                >
                  <input
                    type="radio"
                    name="cancel-reason"
                    value={reason}
                    checked={checked}
                    onChange={() => {
                      setSelectedReason(reason);
                      setError(null);
                    }}
                    className="accent-red-600 w-4 h-4 shrink-0"
                  />
                  <span>{reason}</span>
                </label>
              );
            })}
          </fieldset>

          {selectedReason && (
            <div className="animate-fade-in">
              <div className="flex items-center justify-between mb-1.5">
                <label htmlFor="cancel-detail" className="text-xs font-semibold text-slate-700">
                  {isOther ? 'Please specify your reason' : 'Additional details (optional)'}
                </label>
                <span className="text-[11px] text-slate-400 tabular-nums">
                  {customDetail.length}/{MAX_REASON_LEN - 60}
                </span>
              </div>
              <textarea
                id="cancel-detail"
                rows={3}
                disabled={submitting}
                required={isOther}
                maxLength={MAX_REASON_LEN - 60}
                value={customDetail}
                onChange={(e) => {
                  setCustomDetail(e.target.value);
                  setError(null);
                }}
                placeholder={
                  isOther
                    ? 'Tell us briefly why you are cancelling...'
                    : 'Share any extra note for our team...'
                }
                className="input-primary !py-2.5 !px-3.5 !text-sm resize-y"
              />
            </div>
          )}

          {error && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs font-semibold text-red-700">
              {error}
            </div>
          )}

          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5 pt-2">
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              className="h-10 px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-sm font-semibold transition-colors disabled:opacity-50"
            >
              {keepLabel}
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="h-10 px-5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-semibold transition-colors shadow-sm disabled:opacity-50 flex items-center justify-center gap-2"
            >
              {submitting ? 'Cancelling...' : confirmLabel}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
