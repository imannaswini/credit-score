import React from 'react';
import { Bell, FileWarning, Scale, ShieldCheck, Sparkles } from 'lucide-react';
import { Badge, Card, EmptyState } from '../ui';
import { DashboardNotification } from '../../types/dashboard';

interface NotificationsPanelProps {
  notifications: DashboardNotification[];
  onMarkAllRead: () => void;
}

const CATEGORY_ICON: Record<DashboardNotification['category'], React.ReactNode> = {
  document: <FileWarning className="h-4 w-4 text-[#14452F]" />,
  policy: <Scale className="h-4 w-4 text-[#9A5B13]" />,
  assessment: <Sparkles className="h-4 w-4 text-[#14452F]" />,
  system: <ShieldCheck className="h-4 w-4 text-[#176944]" />,
};

export const NotificationsPanel: React.FC<NotificationsPanelProps> = ({
  notifications,
  onMarkAllRead,
}) => {
  const unreadCount = notifications.filter((n) => n.unread).length;

  return (
    <Card variant="default" padding="md" className="space-y-4">
      <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#ECEAE2]">
        <div className="flex items-center gap-2">
          <Bell className="h-4 w-4 text-[#14452F]" />
          <h2 className="text-base font-semibold text-[#111C17]">Notifications</h2>
          {unreadCount > 0 && <Badge tone="forest">{unreadCount} New</Badge>}
        </div>
        {unreadCount > 0 && (
          <button
            type="button"
            onClick={onMarkAllRead}
            className="text-xs font-semibold text-[#14452F] hover:underline cursor-pointer"
          >
            Mark all read
          </button>
        )}
      </div>

      {notifications.length === 0 ? (
        <div className="py-4">
          <EmptyState title="You’re all caught up" description="No institutional alerts need your attention." />
        </div>
      ) : (
        <div className="space-y-2.5">
          {notifications.map((item) => (
            <div
              key={item.id}
              className={`rounded-xl border p-3.5 flex items-start gap-3 transition-colors ${
                item.unread
                  ? 'bg-[#F2F7F4] border-[#C9DDD2]'
                  : 'bg-[#FAF9F5] border-[#ECEAE2]'
              }`}
            >
              <div className="h-8 w-8 rounded-lg bg-white border border-[#E2DFD5] flex items-center justify-center shrink-0">
                {CATEGORY_ICON[item.category]}
              </div>
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-[#111C17]">{item.title}</p>
                  <span className="text-[11px] text-[#7E8C85] shrink-0">
                    {item.timestamp}
                  </span>
                </div>
                <p className="text-xs text-[#5A6962] leading-relaxed">{item.message}</p>
              </div>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
};
