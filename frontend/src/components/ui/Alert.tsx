import React from 'react';
import { AlertCircle, AlertTriangle, CheckCircle2, Info } from 'lucide-react';

type AlertTone = 'info' | 'success' | 'warning' | 'error';

interface AlertProps {
  tone?: AlertTone;
  title?: string;
  children: React.ReactNode;
  className?: string;
}

const ALERT_STYLES: Record<
  AlertTone,
  { container: string; icon: React.ReactNode; titleColor: string }
> = {
  info: {
    container: 'bg-[#F2F7F4] border-[#C9DDD2] text-[#36453E]',
    icon: <Info className="h-4 w-4 text-[#14452F] shrink-0 mt-0.5" />,
    titleColor: 'text-[#14452F]',
  },
  success: {
    container: 'bg-[#EAF5EF] border-[#C3E4D2] text-[#176944]',
    icon: <CheckCircle2 className="h-4 w-4 text-[#176944] shrink-0 mt-0.5" />,
    titleColor: 'text-[#176944]',
  },
  warning: {
    container: 'bg-[#FDF4E7] border-[#F3DCBA] text-[#7A470E]',
    icon: <AlertTriangle className="h-4 w-4 text-[#9A5B13] shrink-0 mt-0.5" />,
    titleColor: 'text-[#9A5B13]',
  },
  error: {
    container: 'bg-[#FBECEB] border-[#F2CBC8] text-[#8E281E]',
    icon: <AlertCircle className="h-4 w-4 text-[#A93226] shrink-0 mt-0.5" />,
    titleColor: 'text-[#A93226]',
  },
};

export const Alert: React.FC<AlertProps> = ({
  tone = 'info',
  title,
  children,
  className = '',
}) => {
  const style = ALERT_STYLES[tone];

  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={`rounded-xl border px-4 py-3 text-xs leading-relaxed flex items-start gap-2.5 ${style.container} ${className}`}
    >
      {style.icon}
      <div className="space-y-0.5 flex-1">
        {title && <p className={`font-semibold ${style.titleColor}`}>{title}</p>}
        <div>{children}</div>
      </div>
    </div>
  );
};
