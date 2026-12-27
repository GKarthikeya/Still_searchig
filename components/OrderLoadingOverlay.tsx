import React from 'react';

interface OrderLoadingOverlayProps {
  visible: boolean;
  label?: string;
}

export const OrderLoadingOverlay: React.FC<OrderLoadingOverlayProps> = ({
  visible,
  label = 'Processing your order...',
}) => {
  if (!visible) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      className="fixed inset-0 z-[120] bg-slate-50/90 backdrop-blur-sm flex items-center justify-center p-6 animate-fade-in"
    >
      <div className="bg-white border border-slate-200 rounded-2xl shadow-sm px-7 py-6 flex flex-col items-center gap-3 min-w-[220px]">
        <div className="w-8 h-8 rounded-full border-[2.5px] border-slate-200 border-t-slate-900 animate-spin" />
        <p className="text-sm font-semibold text-slate-800">{label}</p>
      </div>
    </div>
  );
};
