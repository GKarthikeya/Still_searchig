import React, { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import { STORE_UPI_ID, STORE_UPI_PAYEE_NAME } from '../types';
import { CopyButton } from './CopyButton';

export type UpiAppKey = 'gpay' | 'phonepe' | 'paytm' | 'bhim';

function buildUpiQuery(amount: number, note = 'Still Searching Order'): string {
  const safeAmount = Number.isFinite(amount) && amount > 0 ? amount : 0;
  const params = new URLSearchParams({
    pa: STORE_UPI_ID,
    pn: STORE_UPI_PAYEE_NAME,
    cu: 'INR',
    tn: note.slice(0, 60),
  });
  if (safeAmount > 0) {
    params.set('am', safeAmount.toFixed(2));
  }
  // Keep literal @ in pa and spaces as %20 for universal PhonePe/GPay/Paytm/BHIM compatibility
  return params.toString().replace(/\+/g, '%20').replace(/%40/gi, '@');
}

export function buildUpiPaymentUri(amount: number, note = 'Still Searching Order'): string {
  return `upi://pay?${buildUpiQuery(amount, note)}`;
}

export function buildUpiAppUri(app: UpiAppKey, amount: number, note = 'Still Searching Order'): string {
  const query = buildUpiQuery(amount, note);
  if (app === 'gpay') return `tez://upi/pay?${query}`;
  if (app === 'phonepe') return `phonepe://pay?${query}`;
  if (app === 'paytm') return `paytmmp://pay?${query}`;
  return `upi://pay?${query}`;
}

interface UpiPaymentCardProps {
  amount: number;
  note?: string;
  mode?: 'apps' | 'qr' | 'full';
  footerText?: string;
}

const UPI_APPS: { key: UpiAppKey; name: string; subtitle: string }[] = [
  { key: 'gpay', name: 'Google Pay', subtitle: 'Open GPay' },
  { key: 'phonepe', name: 'PhonePe', subtitle: 'Open PhonePe' },
  { key: 'paytm', name: 'Paytm', subtitle: 'Open Paytm' },
  { key: 'bhim', name: 'BHIM / Any UPI', subtitle: 'Choose installed app' },
];

export const UpiPaymentCard: React.FC<UpiPaymentCardProps> = ({
  amount,
  note = 'Still Searching Order',
  mode = 'full',
  footerText,
}) => {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [qrError, setQrError] = useState<string | null>(null);

  const safeAmount = Number.isFinite(amount) && amount > 0 ? amount : 0;
  const formattedAmount = safeAmount.toLocaleString('en-IN', {
    minimumFractionDigits: safeAmount % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  });

  const upiUri = useMemo(() => buildUpiPaymentUri(safeAmount, note), [safeAmount, note]);
  const showQr = mode === 'qr' || mode === 'full';
  const showApps = mode === 'apps' || mode === 'full';

  useEffect(() => {
    if (!showQr) return;
    let active = true;
    setQrError(null);
    QRCode.toDataURL(upiUri, {
      errorCorrectionLevel: 'M',
      margin: 2,
      width: 320,
      color: {
        dark: '#0f172a',
        light: '#ffffff',
      },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch((err) => {
        console.error('Failed to generate UPI QR code:', err);
        if (active) setQrError('Could not generate payment QR code. Please pay using the UPI ID below.');
      });
    return () => {
      active = false;
    };
  }, [upiUri, showQr]);

  const copyRows = (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
      <div className="bg-white border border-slate-200 rounded-lg px-3 py-2 flex items-center justify-between gap-2">
        <div className="min-w-0 text-left">
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">UPI ID</div>
          <div className="text-xs font-mono font-bold text-slate-900 truncate">{STORE_UPI_ID}</div>
        </div>
        <CopyButton value={STORE_UPI_ID} title="Copy UPI ID" />
      </div>
      <div className="bg-white border border-slate-200 rounded-lg px-3 py-2 flex items-center justify-between gap-2">
        <div className="min-w-0 text-left">
          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Exact Amount</div>
          <div className="text-xs font-mono font-bold text-slate-900">₹{safeAmount.toFixed(2)}</div>
        </div>
        <CopyButton value={safeAmount.toFixed(2)} title="Copy amount" />
      </div>
    </div>
  );

  // Compact UPI Apps view (no giant QR — fast tap right under thumb)
  if (mode === 'apps') {
    return (
      <div className="pt-3 space-y-3">
        <p className="text-xs text-slate-600">
          Tap your UPI app to pay <strong className="text-slate-900">₹{formattedAmount}</strong> to{' '}
          <strong className="text-slate-900">{STORE_UPI_PAYEE_NAME}</strong>.
        </p>

        <div className="grid grid-cols-2 gap-2">
          {UPI_APPS.map((app) => (
            <a
              key={app.key}
              href={buildUpiAppUri(app.key, safeAmount, note)}
              className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white hover:border-slate-900 hover:bg-slate-50 px-3 py-2.5 transition"
            >
              <div className="min-w-0 text-left">
                <div className="text-xs sm:text-sm font-bold text-slate-900 truncate">{app.name}</div>
                <div className="text-[11px] text-slate-500 truncate">{app.subtitle}</div>
              </div>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} className="w-4 h-4 text-slate-400 shrink-0">
                <path strokeLinecap="round" strokeLinejoin="round" d="M13.5 6H5.25A2.25 2.25 0 003 8.25v10.5A2.25 2.25 0 005.25 21h10.5A2.25 2.25 0 0018 18.75V10.5m-10.5 6L21 3m0 0h-5.25M21 3v5.25" />
              </svg>
            </a>
          ))}
        </div>

        {copyRows}

        {footerText && <p className="text-[11px] text-slate-500">{footerText}</p>}
      </div>
    );
  }

  // Compact QR Code view (clean centered QR + save + copy rows)
  if (mode === 'qr') {
    return (
      <div className="pt-3 space-y-3">
        <div className="flex flex-col sm:flex-row items-center gap-4">
          <div className="bg-white p-2.5 rounded-xl border border-slate-200 shadow-sm w-[176px] h-[176px] flex items-center justify-center shrink-0">
            {qrError ? (
              <p className="text-xs text-red-600 text-center px-2">{qrError}</p>
            ) : qrDataUrl ? (
              <img
                src={qrDataUrl}
                alt={`UPI QR code for ₹${safeAmount.toFixed(2)} to ${STORE_UPI_PAYEE_NAME}`}
                className="w-full h-full object-contain rounded-lg"
              />
            ) : (
              <span className="text-xs text-slate-400">Generating QR...</span>
            )}
          </div>

          <div className="flex-1 w-full space-y-2.5 text-center sm:text-left">
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Scan with any UPI app
              </div>
              <div className="text-2xl font-extrabold text-slate-900 mt-0.5">₹{formattedAmount}</div>
              <div className="text-xs text-slate-600 mt-0.5">
                Payee: <strong className="text-slate-900">{STORE_UPI_PAYEE_NAME}</strong>
              </div>
            </div>

            {qrDataUrl && (
              <a
                href={qrDataUrl}
                download={`stillsearching-upi-${safeAmount.toFixed(2)}.png`}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-bold transition"
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} className="w-3.5 h-3.5">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5M16.5 12L12 16.5m0 0L7.5 12m4.5 4.5V3" />
                </svg>
                Save QR Image
              </a>
            )}
          </div>
        </div>

        {copyRows}

        {footerText && <p className="text-[11px] text-slate-500">{footerText}</p>}
      </div>
    );
  }

  // Full view fallback
  return (
    <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50/60 p-4 space-y-4">
      {showQr && (
        <div className="flex flex-col sm:flex-row items-center gap-4">
          <div className="bg-white p-2.5 rounded-xl border border-slate-200 shadow-sm w-[184px] h-[184px] flex items-center justify-center shrink-0">
            {qrError ? (
              <p className="text-xs text-red-600 text-center px-2">{qrError}</p>
            ) : qrDataUrl ? (
              <img
                src={qrDataUrl}
                alt={`UPI QR code for ₹${safeAmount.toFixed(2)} to ${STORE_UPI_PAYEE_NAME}`}
                className="w-full h-full object-contain rounded-lg"
              />
            ) : (
              <span className="text-xs text-slate-400">Generating QR...</span>
            )}
          </div>
          <div className="flex-1 w-full space-y-2 text-center sm:text-left">
            <div className="text-2xl font-extrabold text-slate-900">₹{formattedAmount}</div>
            <p className="text-xs text-slate-600">
              Auto-fills <strong>₹{safeAmount.toFixed(2)}</strong> to <strong>{STORE_UPI_PAYEE_NAME}</strong>.
            </p>
            {qrDataUrl && (
              <a
                href={qrDataUrl}
                download={`stillsearching-upi-${safeAmount.toFixed(2)}.png`}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-bold transition"
              >
                Save QR
              </a>
            )}
          </div>
        </div>
      )}
      {showApps && (
        <div className="grid grid-cols-2 gap-2">
          {UPI_APPS.map((app) => (
            <a
              key={app.key}
              href={buildUpiAppUri(app.key, safeAmount, note)}
              className="rounded-lg border border-slate-200 bg-white hover:border-slate-900 px-3 py-2 text-xs font-bold text-slate-900 text-center transition"
            >
              {app.name}
            </a>
          ))}
        </div>
      )}
      {copyRows}
      {footerText && <p className="text-[11px] text-slate-500">{footerText}</p>}
    </div>
  );
};
