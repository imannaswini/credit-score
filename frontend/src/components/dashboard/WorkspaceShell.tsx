import React, { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  Bell,
  Building2,
  CheckCircle2,
  ClipboardCheck,
  FileCheck2,
  LayoutDashboard,
  LogOut,
  Menu,
  Scale,
  Users,
  X,
} from 'lucide-react';
import { Alert, BrandLogo, Badge, Button, Card } from '../ui';
import { BankDashboardDataset, DashboardNotification } from '../../types/dashboard';
import { useAuth } from '../../context/AuthContext';
import { useWorkspace } from '../../context/WorkspaceContext';
import { isEligibleActiveEmployee } from '../../api';

interface WorkspaceShellProps {
  dataset: BankDashboardDataset | null;
  notifications: DashboardNotification[];
  onMarkAllRead: () => void;
  pageTitle: string;
  pageSubtitle?: string;
  children: React.ReactNode;
}

const WORKSPACE_NAV_ITEMS = [
  { label: 'Overview', to: '/dashboard', icon: LayoutDashboard, end: true },
  { label: 'Customer Management', to: '/dashboard/customers', icon: Users, end: false },
  { label: 'Document Management', to: '/dashboard/documents', icon: FileCheck2, end: false },
  { label: 'Loan Products & Policies', to: '/dashboard/loan-products', icon: Scale, end: false },
  { label: 'Credit Assessment', to: '/dashboard/assessments', icon: ClipboardCheck, end: false },
];

export const WorkspaceShell: React.FC<WorkspaceShellProps> = ({
  dataset,
  notifications,
  onMarkAllRead,
  pageTitle,
  pageSubtitle,
  children,
}) => {
  const navigate = useNavigate();
  const { employee: authEmployee, logout } = useAuth();
  const { bankIdentityStatus, bankIdentityError } = useWorkspace();
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [notifPopoverOpen, setNotifPopoverOpen] = useState(false);
  const [isSigningOut, setIsSigningOut] = useState(false);

  const handleSignOut = async () => {
    if (isSigningOut) return;
    setIsSigningOut(true);
    try {
      await logout();
    } finally {
      setIsSigningOut(false);
      navigate('/login', { replace: true });
    }
  };

  if (bankIdentityStatus === 'initializing') {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#FAF9F5] text-[#111C17] p-4">
        <Card className="px-6 py-5 flex items-center gap-3">
          <span className="size-4 animate-spin rounded-full border-2 border-[#14452F]/25 border-t-[#14452F]" />
          <span className="text-xs font-medium text-[#36453E]">
            Resolving authenticated bank workspace...
          </span>
        </Card>
      </div>
    );
  }

  if (!dataset || !authEmployee || bankIdentityStatus !== 'resolved') {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#FAF9F5] text-[#111C17] p-4">
        <Card className="max-w-md w-full p-6 space-y-4">
          <Alert tone="error" title="Institutional Bank Verification Required">
            {bankIdentityError ||
              'Unable to verify your authenticated bank institution. Sign in again to continue.'}
          </Alert>
          <div className="flex justify-end">
            <Button type="button" variant="primary" onClick={handleSignOut} loading={isSigningOut}>
              Return to Sign In
            </Button>
          </div>
        </Card>
      </div>
    );
  }

  const displayName = authEmployee.full_name;
  const displayDesignation = authEmployee.designation;
  const displayEmployeeId = authEmployee.employee_id;
  const displayInitials = dataset.employee.initials;
  const displayActive = isEligibleActiveEmployee(authEmployee);

  const unreadCount = notifications.filter((n) => n.unread).length;

  const sidebarContent = (
    <div className="flex flex-col h-full bg-[#0F3424] text-white">
      {/* Brand + Bank Identity Header */}
      <div className="px-5 py-5 border-b border-white/12 space-y-4">
        <div className="flex items-center justify-between">
          <Link to="/" aria-label="AVENOR Landing">
            <BrandLogo variant="light" />
          </Link>
          <button
            type="button"
            onClick={() => setMobileSidebarOpen(false)}
            className="lg:hidden p-1.5 rounded-lg text-white/70 hover:text-white hover:bg-white/10 cursor-pointer"
            aria-label="Close sidebar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Bank-Specific Branding Box */}
        <div className="rounded-xl bg-white/8 border border-white/12 p-3 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#A7D7BE]">
              <Building2 className="h-3.5 w-3.5" />
              {dataset.shortCode}
            </span>
            <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-white/12 text-white/90">
              {dataset.employee.branchCode}
            </span>
          </div>
          <p className="text-sm font-semibold text-white leading-snug">
            {dataset.bankName}
          </p>
          <p className="text-[11px] text-white/65">{dataset.accentLabel}</p>
        </div>
      </div>

      {/* Navigation Links */}
      <nav
        className="flex-1 px-3 py-4 space-y-1 overflow-y-auto"
        aria-label="Employee workspace navigation"
      >
        <p className="px-3 pb-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-white/45">
          Underwriting Modules
        </p>
        {WORKSPACE_NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              onClick={() => setMobileSidebarOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-medium transition-colors ${
                  isActive
                    ? 'relative bg-forest-700 text-white font-semibold shadow-card before:absolute before:inset-y-2 before:left-0 before:w-0.5 before:rounded-r before:bg-white'
                    : 'text-white/80 hover:bg-white/10 hover:text-white'
                }`
              }
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{item.label}</span>
            </NavLink>
          );
        })}
      </nav>

      {/* Employee Profile & Designation Footer */}
      <div className="p-4 border-t border-white/12 space-y-3">
        <div className="rounded-xl bg-white/8 border border-white/12 p-3 flex items-start gap-3">
          <div className="h-9 w-9 rounded-full bg-[#E7F0EB] text-[#14452F] font-bold text-xs flex items-center justify-center shrink-0">
            {displayInitials}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <p className="text-xs font-semibold text-white truncate">
                {displayName}
              </p>
              {displayActive && (
                <CheckCircle2
                  className="h-3.5 w-3.5 text-[#A7D7BE] shrink-0"
                  aria-label="Active Verified-Email Employee"
                />
              )}
            </div>
            <p className="text-[11px] text-white/75 truncate">
              {displayDesignation}
            </p>
            <p className="text-[10px] font-['JetBrains_Mono',monospace] text-white/55 mt-0.5">
              ID: {displayEmployeeId}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleSignOut}
          disabled={isSigningOut}
          className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-xs font-medium text-white/80 hover:text-white hover:bg-white/10 border border-white/12 transition-colors cursor-pointer disabled:opacity-60"
        >
          <LogOut className="h-3.5 w-3.5" />
          {isSigningOut ? 'Signing Out...' : 'Sign Out'}
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#FAF9F5] text-[#111C17]">
      {/* Desktop Fixed Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 border-r border-forest-950">
        <div className="sticky top-0 h-screen">{sidebarContent}</div>
      </aside>

      {/* Mobile Drawer Sidebar */}
      {mobileSidebarOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/40 backdrop-blur-xs"
            onClick={() => setMobileSidebarOpen(false)}
          />
          <aside className="relative z-10 w-72 max-w-[85vw] h-full shadow-xl">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 bg-canvas/95 border-b border-border-default shadow-[0_1px_3px_rgba(17,28,23,0.025)]">
          <div className="px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileSidebarOpen(true)}
                className="lg:hidden p-2 rounded-lg bg-white border border-[#E2DFD5] text-[#111C17] hover:bg-[#F4F2EB] cursor-pointer"
                aria-label="Open navigation sidebar"
              >
                <Menu className="h-4.5 w-4.5" />
              </button>
              <div className="min-w-0">
                <h1 className="text-base sm:text-lg font-semibold text-[#111C17] truncate">
                  {pageTitle}
                </h1>
                {pageSubtitle && (
                  <p className="text-xs text-[#5A6962] truncate hidden sm:block">
                    {pageSubtitle}
                  </p>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
              {/* Non-editable Authenticated Institutional Bank Display */}
              <div
                className="hidden sm:flex items-center gap-2 rounded-lg bg-white border border-[#E2DFD5] px-3 py-1.5"
                aria-label="Authenticated bank institution"
                data-testid="authenticated-bank-identity"
              >
                <Building2 className="h-3.5 w-3.5 text-[#14452F]" />
                <span className="text-xs font-medium text-[#111C17]">
                  {dataset.bankName} ({dataset.shortCode})
                </span>
              </div>

              {/* Notifications Popover Trigger */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setNotifPopoverOpen((prev) => !prev)}
                  className="relative p-2 rounded-lg bg-white border border-[#E2DFD5] text-[#36453E] hover:bg-[#F4F2EB] transition-colors cursor-pointer"
                  aria-label="Notifications"
                >
                  <Bell className="h-4.5 w-4.5" />
                  {unreadCount > 0 && (
                    <span className="absolute -top-1 -right-1 h-4 min-w-4 px-1 rounded-full bg-[#14452F] text-white text-[10px] font-bold flex items-center justify-center">
                      {unreadCount}
                    </span>
                  )}
                </button>

                {notifPopoverOpen && (
                  <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-2xl bg-white border border-[#E2DFD5] shadow-[0_8px_28px_rgba(17,28,23,0.12)] z-40 overflow-hidden">
                    <div className="px-4 py-3 bg-[#F4F2EB] border-b border-[#E2DFD5] flex items-center justify-between">
                      <span className="text-xs font-semibold text-[#111C17]">
                        Notifications ({unreadCount} unread)
                      </span>
                      {unreadCount > 0 && (
                        <button
                          type="button"
                          onClick={onMarkAllRead}
                          className="text-[11px] font-semibold text-[#14452F] hover:underline cursor-pointer"
                        >
                          Mark all read
                        </button>
                      )}
                    </div>
                    <div className="max-h-72 overflow-y-auto divide-y divide-[#ECEAE2]">
                      {notifications.map((n) => (
                        <div
                          key={n.id}
                          className={`px-4 py-3 text-xs space-y-1 ${
                            n.unread ? 'bg-[#F2F7F4]/60' : 'bg-white'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-[#111C17]">{n.title}</span>
                            <span className="text-[10px] text-[#7E8C85]">{n.timestamp}</span>
                          </div>
                          <p className="text-[11px] text-[#5A6962] leading-relaxed">
                            {n.message}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <Badge tone="forest" className="hidden md:inline-flex">
                {dataset.employee.branchName}
              </Badge>
            </div>
          </div>
        </header>

        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 sm:py-8">{children}</main>
      </div>
    </div>
  );
};
