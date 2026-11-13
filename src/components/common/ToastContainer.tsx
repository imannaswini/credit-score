import React from 'react';
import { CheckCircle2, AlertCircle, Info, AlertTriangle, X } from 'lucide-react';
import { useApp } from '../../context/AppContext';

export const ToastContainer: React.FC = () => {
  const { toasts, removeToast } = useApp();

  if (toasts.length === 0) return null;

  return (
    <div className="fixed bottom-5 right-5 z-50 flex flex-col gap-2.5 max-w-sm w-full pointer-events-none">
      {toasts.map((toast) => {
        let icon = <Info size={18} className="text-[#1F5EFF] shrink-0 mt-0.5" />;
        let borderClass = 'border-[#E3E8EF]';
        let bgClass = 'bg-white';
        let titleColor = 'text-[#0F1C2E]';

        if (toast.type === 'success') {
          icon = <CheckCircle2 size={18} className="text-[#13806B] shrink-0 mt-0.5" />;
          borderClass = 'border-[#13806B]/30';
          bgClass = 'bg-[#E6F6F2]';
          titleColor = 'text-[#13806B]';
        } else if (toast.type === 'error' || toast.type === 'warning') {
          icon = <AlertTriangle size={18} className="text-[#B45F06] shrink-0 mt-0.5" />;
          borderClass = 'border-[#B45F06]/30';
          bgClass = 'bg-[#FFF4E0]';
          titleColor = 'text-[#B45F06]';
        }

        return (
          <div
            key={toast.id}
            className={`pointer-events-auto flex items-start gap-3 p-3.5 rounded-lg border ${borderClass} ${bgClass} shadow-lg transition-all transform animate-in slide-in-from-bottom-2 duration-200`}
          >
            {icon}
            <div className="flex-1 min-w-0">
              <h5 className={`text-xs font-bold font-['Manrope'] ${titleColor}`}>
                {toast.title}
              </h5>
              <p className="text-xs text-[#5B6B7F] mt-0.5 leading-relaxed">
                {toast.message}
              </p>
            </div>
            <button
              onClick={() => removeToast(toast.id)}
              className="text-[#8896A6] hover:text-[#0F1C2E] p-1 rounded-sm transition-colors"
              aria-label="Close notification"
            >
              <X size={14} />
            </button>
          </div>
        );
      })}
    </div>
  );
};
