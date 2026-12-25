import React, { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import { STORE_UPI_ID, STORE_UPI_PAYEE_NAME } from '../types';

export function buildUpiPaymentUri(amount: number, note = 'Still Searching Order'): string {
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
  return `upi://pay?${params.toString().replace(/\+/g, '%20').replace(/%40/gi, '@')}`;
}

interface UpiPaymentCardProps {
  amount: number;
  note?: string;
}

export const UpiPaymentCard: React.FC<UpiPaymentCardProps> = ({
  amount,
  note = 'Still Searching Order',
}) => {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [qrError, setQrError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const safeAmount = Number.isFinite(amount) && amount > 0 ? amount : 0;
  const formattedAmount = safeAmount.toLocaleString('en-IN', {
    minimumFractionDigits: safeAmount % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  });

  const upiUri = useMemo(() => buildUpiPaymentUri(safeAmount, note), [safeAmount, note]);

  useEffect(() => {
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
  }, [upiUri]);

  const handleCopyUpi = async () => {
    try {
      await navigator.clipboard.writeText(STORE_UPI_ID);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="mt-5 rounded-2xl border border-blue-200 bg-gradient-to-b from-blue-50/70 to-white p-4 sm:p-6 animate-fade-in">
      <div className="flex flex-col md:flex-row items-center md:items-start gap-6">
        {/* Dynamic Auto-Amount QR Box */}
        <div className="flex flex-col items-center shrink-0">
          <div className="bg-white p-3 rounded-2xl border border-slate-200 shadow-sm w-[220px] h-[220px] flex items-center justify-center">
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
          <span className="mt-2.5 text-sm font-bold text-slate-900">{STORE_UPI_PAYEE_NAME}</span>
          <span className="text-[11px] font-medium text-slate-500">Scan with any UPI app</span>
        </div>

        {/* Payment Details & Actions */}
        <div className="flex-1 w-full space-y-4 text-center md:text-left">
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-blue-700">
              Exact Auto-Amount UPI Payment
            </div>
            <div className="text-3xl font-extrabold text-slate-900 mt-1">
              ₹{formattedAmount}
            </div>
            <p className="text-xs sm:text-sm text-slate-600 mt-1 leading-relaxed">
              This QR code automatically fills <strong>₹{safeAmount.toFixed(2)}</strong> in PhonePe, Google Pay, Paytm, BHIM, or any UPI app.
            </p>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-3">
            <div className="min-w-0 text-left">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">UPI ID</div>
              <div className="text-sm font-mono font-bold text-slate-900 truncate">{STORE_UPI_ID}</div>
            </div>
            <button
              type="button"
              onClick={handleCopyUpi}
              className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold shrink-0 transition"
            >
              {copied ? 'Copied!' : 'Copy'}
            </button>
          </div>

          <div className="flex flex-col sm:flex-row gap-2.5">
            <a
              href={upiUri}
              className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-bold transition shadow-sm"
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} className="w-4 h-4">
                <path strokeLinecap="round" strokeLinejoin="round" d="M13.5 6H5.25A2.25 2.25 0 003 8.25v10.5A2.25 2.25 0 005.25 21h10.5A2.25 2.25 0 0018 18.75V10.5m-10.5 6L21 3m0 0h-5.25M21 3v5.25" />
              </svg>
              Pay ₹{formattedAmount} in UPI App
            </a>
            {qrDataUrl && (
              <a
                href={qrDataUrl}
                download={`stillsearching-upi-${safeAmount.toFixed(2)}.png`}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-sm font-semibold transition"
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} className="w-4 h-4">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5M16.5 12L12 16.5m0 0L7.5 12m4.5 4.5V3" />
                </svg>
                Save QR
              </a>
            )}
          </div>

          <p className="text-[11px] text-slate-500">
            After completing the payment, click <strong>Place Order</strong> to confirm your purchase.
          </p>
        </div>
      </div>
    </div>
  );
};
