import React, { useEffect, useState } from 'react';

interface TwoStepConfirmButtonProps {
  label: string;
  confirmLabel?: string;
  cancelLabel?: string;
  busyLabel?: string;
  disabled?: boolean;
  className?: string;
  confirmClassName?: string;
  cancelClassName?: string;
  wrapperClassName?: string;
  autoResetMs?: number;
  onConfirm: () => void | Promise<void>;
}

/**
 * Clean inline two-step confirmation for sensitive user/admin actions.
 * Step 1: User clicks the action button.
 * Step 2: Button switches to a concise one-word confirmation ("Sure?" / "Confirm")
 *         with a quick cancel option, auto-resetting if untouched.
 */
export const TwoStepConfirmButton: React.FC<TwoStepConfirmButtonProps> = ({
  label,
  confirmLabel = 'Sure?',
  cancelLabel = 'No',
  busyLabel = 'Saving...',
  disabled = false,
  className = 'px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-bold transition',
  confirmClassName = 'px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition',
  cancelClassName = 'px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-600 text-xs font-bold transition',
  wrapperClassName = 'inline-flex items-center gap-1.5',
  autoResetMs = 5000,
  onConfirm,
}) => {
  const [armed, setArmed] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!armed || busy) return;
    const timer = window.setTimeout(() => setArmed(false), autoResetMs);
    return () => window.clearTimeout(timer);
  }, [armed, busy, autoResetMs]);

  const handleConfirm = async () => {
    if (disabled || busy) return;
    setBusy(true);
    try {
      await onConfirm();
    } finally {
      setBusy(false);
      setArmed(false);
    }
  };

  if (armed) {
    return (
      <span className={wrapperClassName}>
        <button
          type="button"
          disabled={disabled || busy}
          onClick={() => void handleConfirm()}
          className={`${confirmClassName} disabled:opacity-50`}
        >
          {busy ? busyLabel : confirmLabel}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => setArmed(false)}
          className={`${cancelClassName} disabled:opacity-50`}
        >
          {cancelLabel}
        </button>
      </span>
    );
  }

  return (
    <button
      type="button"
      disabled={disabled || busy}
      onClick={() => setArmed(true)}
      className={`${className} disabled:opacity-50`}
    >
      {busy ? busyLabel : label}
    </button>
  );
};
