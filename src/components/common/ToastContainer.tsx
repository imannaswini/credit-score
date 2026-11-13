import React from 'react';
import { CheckCircle2, AlertCircle, Info, AlertTriangle, X } from 'lucide-react';
import { useApp } from '../../context/AppContext';

export const ToastContainer: React.FC = () => {
  const { toasts, removeToast } = useApp();

  if (toasts.length === 0) return null;

  return (
    <div className="fixed top-5 right-5 z-50 flex flex-col gap-2.5 max-w-sm w-full pointer-events-none">
      {toasts.map((toast) => {
        const getIcon = () => {
          switch (toast.type) {
            case 'success':
              return <CheckCircle2 size={18} className="text-emerald-400 shrink-0" />;
            case 'error':
              return <AlertCircle size={18} className="text-[#D62839] shrink-0" />;
            case 'warning':
              return <AlertTriangle size={18} className="text-amber-400 shrink-0" />;
            case 'info':
            default:
              return <Info size={18} className="text-[#648CFF] shrink-0" />;
          }
        };

        const getBorderColor = () => {
          switch (toast.type) {
            case 'success':
              return 'border-emerald-500/30';
            case 'error':
              return 'border-[#D62839]/40';
            case 'warning':
              return 'border-amber-500/30';
            case 'info':
            default:
              return 'border-[#648CFF]/30';
          }
        };

        return (
          <div
            key={toast.id}
            className={`pointer-events-auto flex items-start gap-3 p-3.5 rounded-md border bg-[#181818] shadow-2xl transition-all duration-300 ${getBorderColor()}`}
          >
            {getIcon()}
            <div className="flex-1 min-w-0">
              <h5 className="text-xs font-semibold text-[#F5F5F5]">{toast.title}</h5>
              <p className="text-[11px] text-[#A3A3A3] mt-0.5 leading-relaxed">{toast.message}</p>
            </div>
            <button
              onClick={() => removeToast(toast.id)}
              className="text-[#737373] hover:text-[#F5F5F5] transition-colors p-0.5 -mr-1 -mt-1"
              aria-label="Dismiss"
            >
              <X size={14} />
            </button>
          </div>
        );
      })}
    </div>
  );
};
