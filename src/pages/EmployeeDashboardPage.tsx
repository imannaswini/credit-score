import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  Bell,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleHelp,
  Clock3,
  Download,
  FileClock,
  FileSearch,
  Filter,
  Landmark,
  LayoutDashboard,
  LogOut,
  Menu,
  MoreHorizontal,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  RefreshCw,
  Search,
  Settings,
  ShieldCheck,
  Sliders,
  SlidersHorizontal,
  Sparkles,
  Users,
  X,
  TrendingUp,
  Cpu,
  Scale,
  Eye,
  CheckCircle2,
} from 'lucide-react';
import { Area, AreaChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis, BarChart, Bar } from 'recharts';
import { useApp } from '../context/AppContext';
import { BankBrandBadge } from '../components/common/BankBrandBadge';
import { REGISTERED_BANKS } from '../data/mockData';

type Page =
  | 'Overview'
  | 'Assessments'
  | 'Customers'
  | 'Model Insights'
  | 'Explanation Analysis'
  | 'What-If Simulator'
  | 'Fairness & Bias'
  | 'Assessment History'
  | 'Bank Policies'
  | 'Settings';

const navigation: { name: Page; icon: React.ElementType; group: string }[] = [
  { name: 'Overview', icon: LayoutDashboard, group: 'WORKSPACE' },
  { name: 'Assessments', icon: FileSearch, group: 'WORKSPACE' },
  { name: 'Customers', icon: Users, group: 'WORKSPACE' },
  { name: 'Model Insights', icon: Activity, group: 'INTELLIGENCE' },
  { name: 'Explanation Analysis', icon: Sparkles, group: 'INTELLIGENCE' },
  { name: 'What-If Simulator', icon: SlidersHorizontal, group: 'INTELLIGENCE' },
  { name: 'Fairness & Bias', icon: Scale, group: 'INTELLIGENCE' },
  { name: 'Assessment History', icon: FileClock, group: 'MANAGEMENT' },
  { name: 'Bank Policies', icon: Landmark, group: 'MANAGEMENT' },
  { name: 'Settings', icon: Settings, group: 'MANAGEMENT' },
];

const trend = [
  { m: 'May', n: 310 },
  { m: 'Jun', n: 382 },
  { m: 'Jul', n: 346 },
  { m: 'Aug', n: 455 },
  { m: 'Sep', n: 421 },
  { m: 'Oct', n: 518 },
  { m: 'Nov', n: 486 },
];

const mix = [
  { name: 'Low risk', value: 56, color: '#10B981' },
  { name: 'Moderate', value: 29, color: '#F59E0B' },
  { name: 'High risk', value: 15, color: '#D62839' },
];

const rows = [
  { id: 'CIQ-2841', app: 'AP-7F31A', loan: 'Home loan', risk: 'Low risk', prob: '8.4%', status: 'Completed', date: 'Nov 12, 2026', ebmScore: 842 },
  { id: 'CIQ-2840', app: 'AP-9C24D', loan: 'Personal loan', risk: 'Moderate', prob: '31.7%', status: 'Pending review', date: 'Nov 12, 2026', ebmScore: 688 },
  { id: 'CIQ-2839', app: 'AP-3B88E', loan: 'Auto loan', risk: 'High risk', prob: '76.2%', status: 'Completed', date: 'Nov 11, 2026', ebmScore: 541 },
  { id: 'CIQ-2838', app: 'AP-1A62F', loan: 'Business loan', risk: '—', prob: '—', status: 'Draft', date: 'Nov 11, 2026', ebmScore: 620 },
  { id: 'CIQ-2837', app: 'AP-5D04C', loan: 'Home loan', risk: 'Low risk', prob: '12.1%', status: 'Completed', date: 'Nov 10, 2026', ebmScore: 815 },
  { id: 'CIQ-2836', app: 'AP-8H19K', loan: 'SME Working Cap', risk: 'Moderate', prob: '28.3%', status: 'Completed', date: 'Nov 10, 2026', ebmScore: 710 },
  { id: 'CIQ-2835', app: 'AP-4E90L', loan: 'Auto loan', risk: 'Low risk', prob: '6.9%', status: 'Completed', date: 'Nov 09, 2026', ebmScore: 864 },
];

export const EmployeeDashboardPage: React.FC = () => {
  const navigate = useNavigate();
  const { currentUser, logout, getBankById } = useApp();

  const [page, setPage] = useState<Page>('Overview');
  const [collapsed, setCollapsed] = useState(false);
  const [mobile, setMobile] = useState(false);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('All statuses');
  const [modal, setModal] = useState(false);
  const [step, setStep] = useState(0);
  const [notice, setNotice] = useState(false);

  const bank =
    (currentUser?.bankId && getBankById(currentUser.bankId)) ||
    REGISTERED_BANKS[0];

  const filtered = useMemo(
    () =>
      rows.filter(
        (r) =>
          `${r.id} ${r.app} ${r.loan}`.toLowerCase().includes(query.toLowerCase()) &&
          (filter === 'All statuses' || r.status === filter)
      ),
    [query, filter]
  );

  const go = (p: Page) => {
    setPage(p);
    setMobile(false);
  };

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const userName = currentUser?.fullName || 'Alex Morgan';
  const userRole = currentUser?.title || 'Senior Credit Risk Analyst';
  const userAvatar = currentUser?.avatar || 'AM';

  return (
    <div className="min-h-screen bg-[#101010] text-[#F5F5F5] flex selection:bg-[#D62839]/30 selection:text-white">
      {/* Mobile Backdrop */}
      {mobile && (
        <div
          className="fixed inset-0 z-40 bg-black/80 backdrop-blur-sm md:hidden"
          onClick={() => setMobile(false)}
        />
      )}

      {/* Sidebar - Netflix Style Charcoal Column */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex flex-col bg-[#181818] border-r border-[#262626] transition-all duration-300 ${
          collapsed ? 'w-20' : 'w-64'
        } ${mobile ? 'translate-x-0' : '-translate-x-full md:translate-x-0'}`}
      >
        {/* Brand Area */}
        <div className="h-16 flex items-center justify-between px-4 border-b border-[#262626]">
          {!collapsed ? (
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded bg-[#202020] border border-[#2e2e2e] flex items-center justify-center p-1.5">
                <div className="flex items-end gap-1 h-full">
                  <span className="w-1 h-2.5 bg-[#648CFF] rounded-t-[1px]" />
                  <span className="w-1 h-4 bg-[#D62839] rounded-t-[1px]" />
                  <span className="w-1 h-3 bg-[#A3A3A3] rounded-t-[1px]" />
                </div>
              </div>
              <span className="font-black font-['Manrope'] text-base tracking-wider text-[#F5F5F5]">
                CREDIT<span className="text-[#D62839]">IQ</span>
              </span>
            </div>
          ) : (
            <div className="w-8 h-8 mx-auto rounded bg-[#202020] border border-[#2e2e2e] flex items-center justify-center p-1.5">
              <div className="flex items-end gap-1 h-full">
                <span className="w-1 h-2.5 bg-[#648CFF] rounded-t-[1px]" />
                <span className="w-1 h-4 bg-[#D62839] rounded-t-[1px]" />
                <span className="w-1 h-3 bg-[#A3A3A3] rounded-t-[1px]" />
              </div>
            </div>
          )}

          <button
            onClick={() => setCollapsed(!collapsed)}
            className="hidden md:flex p-1.5 rounded-md text-[#737373] hover:text-[#F5F5F5] hover:bg-[#202020] transition-colors"
            title="Toggle sidebar"
          >
            {collapsed ? <PanelLeftOpen size={16} /> : <PanelLeftClose size={16} />}
          </button>
        </div>

        {/* Dynamic Bank Badge */}
        {!collapsed ? (
          <div className="mx-3 my-3 p-2.5 rounded-md border border-[#262626] bg-[#202020] flex items-center gap-2.5">
            <div className="w-7 h-7 rounded bg-[#181818] border border-[#2a2a2a] flex items-center justify-center text-[#648CFF]">
              <Landmark size={15} />
            </div>
            <div className="flex flex-col min-w-0">
              <span className="text-xs font-semibold text-[#F5F5F5] truncate">{bank.name}</span>
              <span className="text-[10px] text-[#A3A3A3] font-mono truncate">@{bank.domain}</span>
            </div>
          </div>
        ) : (
          <div className="my-3 flex justify-center">
            <div className="w-9 h-9 rounded bg-[#202020] border border-[#262626] flex items-center justify-center text-[#648CFF]" title={bank.name}>
              <Landmark size={16} />
            </div>
          </div>
        )}

        {/* Navigation Categories */}
        <nav className="flex-1 overflow-y-auto px-2 py-2 space-y-4 no-scrollbar">
          {['WORKSPACE', 'INTELLIGENCE', 'MANAGEMENT'].map((group) => (
            <div key={group} className="space-y-1">
              {!collapsed && (
                <div className="px-3 text-[9px] font-bold tracking-widest text-[#525252] uppercase">
                  {group}
                </div>
              )}
              {navigation
                .filter((n) => n.group === group)
                .map((item) => {
                  const isActive = page === item.name;
                  return (
                    <button
                      key={item.name}
                      onClick={() => go(item.name)}
                      className={`w-full flex items-center gap-3 px-3 py-2 rounded-md text-xs font-medium transition-all ${
                        isActive
                          ? 'bg-[#202020] text-[#F5F5F5] font-semibold border-l-2 border-[#D62839]'
                          : 'text-[#A3A3A3] hover:text-[#F5F5F5] hover:bg-[#202020]/60'
                      } ${collapsed ? 'justify-center' : ''}`}
                      title={collapsed ? item.name : undefined}
                    >
                      <item.icon
                        size={16}
                        className={isActive ? 'text-[#D62839]' : 'text-[#737373]'}
                      />
                      {!collapsed && <span>{item.name}</span>}
                      {!collapsed && item.name === 'Assessments' && (
                        <span className="ml-auto text-[10px] font-bold font-mono px-1.5 py-0.2 rounded bg-[#262626] text-[#A3A3A3]">
                          {rows.length}
                        </span>
                      )}
                    </button>
                  );
                })}
            </div>
          ))}
        </nav>

        {/* Sidebar Footer User Area */}
        <div className="p-3 border-t border-[#262626] bg-[#141414] space-y-2">
          {!collapsed && (
            <div className="flex items-center gap-2 px-1 text-[11px] text-[#A3A3A3]">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              <span>EBM Engine Live (IST Node)</span>
            </div>
          )}
          <div className={`flex items-center gap-2.5 ${collapsed ? 'justify-center' : ''}`}>
            <div className="w-8 h-8 rounded-md bg-[#202020] border border-[#333333] flex items-center justify-center font-bold text-xs text-[#F5F5F5] shrink-0">
              {userAvatar}
            </div>
            {!collapsed && (
              <div className="flex flex-col min-w-0 flex-1">
                <span className="text-xs font-semibold text-[#F5F5F5] truncate">{userName}</span>
                <span className="text-[10px] text-[#737373] truncate">{userRole}</span>
              </div>
            )}
            <button
              onClick={handleLogout}
              className="p-1.5 text-[#737373] hover:text-[#D62839] hover:bg-[#202020] rounded-md transition-colors"
              title="Sign Out"
            >
              <LogOut size={15} />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Container */}
      <div
        className={`flex-1 flex flex-col transition-all duration-300 min-w-0 ${
          collapsed ? 'md:ml-20' : 'md:ml-64'
        }`}
      >
        {/* Sticky Topbar */}
        <header className="sticky top-0 z-30 h-16 border-b border-[#262626] bg-[#101010]/95 backdrop-blur-md px-4 sm:px-8 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setMobile(!mobile)}
              className="md:hidden p-1.5 text-[#A3A3A3] hover:text-[#F5F5F5]"
            >
              <Menu size={20} />
            </button>
            <div className="flex items-center gap-2 text-xs text-[#737373]">
              <span>{bank.shortName}</span>
              <ChevronRight size={13} />
              <span className="text-[#F5F5F5] font-semibold">{page}</span>
            </div>
          </div>

          <div className="flex items-center gap-4">
            <div className="hidden sm:flex items-center gap-1.5 text-[11px] text-[#A3A3A3] bg-[#181818] border border-[#262626] px-3 py-1 rounded-md">
              <CalendarDays size={13} className="text-[#648CFF]" />
              <span>Thursday, November 12, 2026</span>
            </div>

            <button
              onClick={() => setNotice(!notice)}
              className="relative p-2 rounded-md text-[#A3A3A3] hover:text-[#F5F5F5] hover:bg-[#181818] transition-colors"
              title="Notifications"
            >
              <Bell size={16} />
              <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[#D62839]" />
            </button>

            <button
              onClick={() => {
                setStep(0);
                setModal(true);
              }}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-bold text-white bg-[#D62839] hover:bg-[#E5394B] shadow-sm shadow-[#D62839]/20 transition-all"
            >
              <Plus size={14} />
              <span>New Assessment</span>
            </button>
          </div>
        </header>

        {notice && (
          <div className="mx-4 sm:mx-8 mt-4 p-3.5 rounded-md border border-[#262626] bg-[#181818] shadow-2xl flex items-center justify-between animate-in fade-in">
            <div className="flex items-center gap-2.5 text-xs">
              <CheckCircle2 size={16} className="text-emerald-400" />
              <span>
                <strong>Compliance Attestation Complete:</strong> Workspace authenticated for {userName} ({bank.name}).
              </span>
            </div>
            <button
              onClick={() => setNotice(false)}
              className="text-[#737373] hover:text-[#F5F5F5]"
            >
              <X size={15} />
            </button>
          </div>
        )}

        {/* Content Body */}
        <div className="p-4 sm:p-8 max-w-7xl mx-auto w-full space-y-8">
          {page === 'Overview' && (
            <DashboardOverviewView
              onNew={() => {
                setStep(0);
                setModal(true);
              }}
              onNavigate={go}
              userName={userName}
              bankName={bank.name}
            />
          )}

          {(page === 'Assessments' || page === 'Assessment History') && (
            <AssessmentsView
              page={page}
              query={query}
              setQuery={setQuery}
              filter={filter}
              setFilter={setFilter}
              data={filtered}
              onNew={() => {
                setStep(0);
                setModal(true);
              }}
            />
          )}

          {page === 'Customers' && <CustomersView />}

          {page === 'Model Insights' && <ModelInsightsView onNew={() => { setStep(0); setModal(true); }} />}

          {page === 'Explanation Analysis' && <ExplanationAnalysisView onNew={() => { setStep(0); setModal(true); }} />}

          {page === 'What-If Simulator' && <WhatIfSimulatorView />}

          {page === 'Fairness & Bias' && <FairnessBiasView />}

          {page === 'Bank Policies' && <BankPoliciesView />}

          {page === 'Settings' && <SettingsView user={currentUser} bank={bank} />}
        </div>
      </div>

      {/* New Credit Assessment Modal */}
      {modal && (
        <AssessmentModal
          step={step}
          setStep={setStep}
          onClose={() => setModal(false)}
        />
      )}
    </div>
  );
};

// -------------------------------------------------------------
// SUB-VIEWS
// -------------------------------------------------------------

function DashboardOverviewView({
  onNew,
  onNavigate,
  userName,
  bankName,
}: {
  onNew: () => void;
  onNavigate: (p: Page) => void;
  userName: string;
  bankName: string;
}) {
  return (
    <div className="space-y-8">
      {/* Netflix-Style Cinematic Billboard Hero */}
      <section className="relative overflow-hidden rounded-lg border border-[#2a2a2a] bg-[#181818] p-8 sm:p-10 shadow-2xl">
        <div
          className="absolute inset-0 bg-cover bg-center opacity-15 pointer-events-none brightness-50 contrast-125"
          style={{
            backgroundImage:
              "url('https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?auto=format&fit=crop&w=2000&q=85')",
          }}
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#181818] via-[#181818]/90 to-transparent pointer-events-none" />

        <div className="relative z-10 max-w-2xl space-y-4">
          <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-[#101010] border border-[#2e2e2e] text-[10.5px] font-mono text-[#A3A3A3]">
            <span className="w-2 h-2 rounded-full bg-[#D62839] animate-pulse" />
            <span>INTELLIGENCE IN CONTEXT · {bankName.toUpperCase()}</span>
          </div>

          <h1 className="text-3xl sm:text-4xl font-black font-['Manrope'] text-[#F5F5F5] leading-tight">
            Credit Decisions, <span className="text-[#D62839]">Made Transparent.</span>
          </h1>

          <p className="text-xs sm:text-sm text-[#A3A3A3] leading-relaxed max-w-xl">
            Bringing interpretable boosting machines (EBM), counterfactual recourse, and demographic
            fairness auditing to {bankName}'s credit underwriting operations.
          </p>

          <div className="pt-2 flex flex-wrap items-center gap-3">
            <button
              onClick={onNew}
              className="px-6 py-2.5 rounded-md text-xs font-bold text-white bg-[#D62839] hover:bg-[#E5394B] shadow-lg shadow-[#D62839]/25 transition-all flex items-center gap-2"
            >
              <Plus size={15} />
              <span>Start an Assessment</span>
            </button>

            <button
              onClick={() => onNavigate('Model Insights')}
              className="px-5 py-2.5 rounded-md text-xs font-semibold text-[#F5F5F5] bg-[#202020] border border-[#333333] hover:bg-[#282828] transition-all flex items-center gap-2"
            >
              <span>Explore Model Insights</span>
              <ArrowRight size={14} />
            </button>
          </div>
        </div>
      </section>

      {/* Netflix Horizontal Browsing Rail: Quick Navigation & Intelligence Features */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-bold uppercase tracking-widest text-[#737373]">
            Intelligence Modules
          </h3>
          <span className="text-[11px] text-[#A3A3A3]">Quick Access</span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <div
            onClick={() => onNavigate('Explanation Analysis')}
            className="p-4 rounded-lg border border-[#262626] bg-[#181818] hover:border-[#D62839]/60 hover:bg-[#202020] cursor-pointer transition-all group"
          >
            <Sparkles size={18} className="text-[#D62839] mb-2 group-hover:scale-110 transition-transform" />
            <h4 className="text-xs font-bold text-[#F5F5F5]">Feature Attribution</h4>
            <p className="text-[10px] text-[#737373] mt-1">SHAP & EBM score contributors</p>
          </div>

          <div
            onClick={() => onNavigate('What-If Simulator')}
            className="p-4 rounded-lg border border-[#262626] bg-[#181818] hover:border-[#648CFF]/60 hover:bg-[#202020] cursor-pointer transition-all group"
          >
            <SlidersHorizontal size={18} className="text-[#648CFF] mb-2 group-hover:scale-110 transition-transform" />
            <h4 className="text-xs font-bold text-[#F5F5F5]">What-If Simulation</h4>
            <p className="text-[10px] text-[#737373] mt-1">Counterfactual applicant recourse</p>
          </div>

          <div
            onClick={() => onNavigate('Fairness & Bias')}
            className="p-4 rounded-lg border border-[#262626] bg-[#181818] hover:border-emerald-500/60 hover:bg-[#202020] cursor-pointer transition-all group"
          >
            <Scale size={18} className="text-emerald-400 mb-2 group-hover:scale-110 transition-transform" />
            <h4 className="text-xs font-bold text-[#F5F5F5]">Fair Lending Audit</h4>
            <p className="text-[10px] text-[#737373] mt-1">Demographic parity & disparity index</p>
          </div>

          <div
            onClick={() => onNavigate('Model Insights')}
            className="p-4 rounded-lg border border-[#262626] bg-[#181818] hover:border-[#D62839]/60 hover:bg-[#202020] cursor-pointer transition-all group"
          >
            <Activity size={18} className="text-amber-400 mb-2 group-hover:scale-110 transition-transform" />
            <h4 className="text-xs font-bold text-[#F5F5F5]">Model Performance</h4>
            <p className="text-[10px] text-[#737373] mt-1">88.4% ROC-AUC calibration</p>
          </div>
        </div>
      </section>

      {/* High-Impact Analytics KPI Grid */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-5 rounded-lg border border-[#262626] bg-[#181818] flex flex-col justify-between">
          <div className="flex items-center justify-between text-xs text-[#A3A3A3]">
            <span>Total Ingested Applications</span>
            <MoreHorizontal size={15} />
          </div>
          <div className="text-3xl font-black font-['Manrope'] text-[#F5F5F5] my-2">1,284</div>
          <div className="flex items-center gap-1.5 text-[11px] text-emerald-400 font-semibold">
            <ArrowUpRight size={13} />
            <span>+12.8%</span>
            <span className="text-[#737373] font-normal">vs last month</span>
          </div>
        </div>

        <div className="p-5 rounded-lg border border-[#262626] bg-[#181818] flex flex-col justify-between">
          <div className="flex items-center justify-between text-xs text-[#A3A3A3]">
            <span>High-Risk Assessments</span>
            <MoreHorizontal size={15} />
          </div>
          <div className="text-3xl font-black font-['Manrope'] text-[#D62839] my-2">186</div>
          <div className="flex items-center gap-1.5 text-[11px] text-[#D62839] font-semibold">
            <ArrowDownRight size={13} />
            <span>-3.2%</span>
            <span className="text-[#737373] font-normal">default threshold</span>
          </div>
        </div>

        <div className="p-5 rounded-lg border border-[#262626] bg-[#181818] flex flex-col justify-between">
          <div className="flex items-center justify-between text-xs text-[#A3A3A3]">
            <span>Low-Risk Approvals</span>
            <MoreHorizontal size={15} />
          </div>
          <div className="text-3xl font-black font-['Manrope'] text-[#648CFF] my-2">712</div>
          <div className="flex items-center gap-1.5 text-[11px] text-emerald-400 font-semibold">
            <ArrowUpRight size={13} />
            <span>+8.6%</span>
            <span className="text-[#737373] font-normal">prime borrowers</span>
          </div>
        </div>

        <div className="p-5 rounded-lg border border-[#262626] bg-[#181818] flex flex-col justify-between">
          <div className="flex items-center justify-between text-xs text-[#A3A3A3]">
            <span>Underwriter Review Queue</span>
            <MoreHorizontal size={15} />
          </div>
          <div className="text-3xl font-black font-['Manrope'] text-amber-400 my-2">24</div>
          <div className="flex items-center gap-1.5 text-[11px] text-amber-400 font-semibold">
            <Clock3 size={13} />
            <span>Action Required</span>
            <span className="text-[#737373] font-normal">oldest: 2h ago</span>
          </div>
        </div>
      </section>

      {/* Analytics Charts Grid */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Assessment Volume Trend Chart */}
        <div className="lg:col-span-8 p-6 rounded-lg border border-[#262626] bg-[#181818] space-y-4">
          <div className="flex items-start justify-between">
            <div>
              <span className="text-[10px] font-bold tracking-widest uppercase text-[#737373]">
                PORTFOLIO ACTIVITY
              </span>
              <h3 className="text-base font-extrabold font-['Manrope'] text-[#F5F5F5] mt-0.5">
                Assessment Ingestion Trend
              </h3>
              <p className="text-xs text-[#A3A3A3]">Evaluations conducted over the last 7 months</p>
            </div>
            <div className="text-right">
              <strong className="text-xl font-bold font-mono text-[#F5F5F5]">2,918</strong>
              <div className="text-[10px] text-emerald-400 font-semibold flex items-center justify-end gap-1">
                <ArrowUpRight size={12} /> +18.4% this period
              </div>
            </div>
          </div>

          <div className="h-56 w-full pt-2">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={trend} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <defs>
                  <linearGradient id="netflixCrimsonGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#D62839" stopOpacity={0.35} />
                    <stop offset="100%" stopColor="#D62839" stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="#222222" vertical={false} />
                <XAxis dataKey="m" axisLine={false} tickLine={false} tick={{ fill: '#737373', fontSize: 11 }} />
                <YAxis axisLine={false} tickLine={false} tick={{ fill: '#737373', fontSize: 11 }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#181818',
                    borderColor: '#262626',
                    borderRadius: 6,
                    color: '#F5F5F5',
                    fontSize: 12,
                  }}
                />
                <Area type="monotone" dataKey="n" stroke="#D62839" strokeWidth={2.5} fill="url(#netflixCrimsonGrad)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Risk Distribution Donut */}
        <div className="lg:col-span-4 p-6 rounded-lg border border-[#262626] bg-[#181818] flex flex-col justify-between">
          <div>
            <span className="text-[10px] font-bold tracking-widest uppercase text-[#737373]">
              RISK DISTRIBUTION
            </span>
            <h3 className="text-base font-extrabold font-['Manrope'] text-[#F5F5F5] mt-0.5">
              Portfolio Quality
            </h3>
            <p className="text-xs text-[#A3A3A3]">1,284 total evaluated applicants</p>
          </div>

          <div className="relative h-44 w-full flex items-center justify-center my-2">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={mix}
                  dataKey="value"
                  innerRadius={55}
                  outerRadius={75}
                  startAngle={90}
                  endAngle={-270}
                  paddingAngle={3}
                  stroke="none"
                >
                  {mix.map((x) => (
                    <Cell key={x.name} fill={x.color} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#181818',
                    borderColor: '#262626',
                    borderRadius: 6,
                    color: '#F5F5F5',
                    fontSize: 11,
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
            <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
              <span className="text-lg font-bold font-mono text-[#F5F5F5]">1,284</span>
              <span className="text-[9.5px] text-[#737373] uppercase">Cases</span>
            </div>
          </div>

          <div className="space-y-2 pt-2 border-t border-[#262626] text-xs">
            {mix.map((m) => (
              <div key={m.name} className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-sm" style={{ backgroundColor: m.color }} />
                  <span className="text-[#A3A3A3]">{m.name}</span>
                </div>
                <span className="font-mono font-bold text-[#F5F5F5]">{m.value}%</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Recent Assessments Table Preview */}
      <section className="rounded-lg border border-[#262626] bg-[#181818] p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-base font-extrabold font-['Manrope'] text-[#F5F5F5]">
              Recent Loan Underwriting Assessments
            </h3>
            <p className="text-xs text-[#A3A3A3]">Live stream of applications evaluated through the EBM model</p>
          </div>
          <button
            onClick={() => onNavigate('Assessments')}
            className="text-xs font-semibold text-[#D62839] hover:text-[#E5394B] flex items-center gap-1"
          >
            <span>View All Records</span>
            <ChevronRight size={14} />
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#262626] bg-[#101010] text-[10px] text-[#737373] uppercase font-semibold">
                <th className="py-3 px-4">Assessment ID</th>
                <th className="py-3 px-4">Applicant Ref</th>
                <th className="py-3 px-4">Loan Type</th>
                <th className="py-3 px-4">EBM Credit Score</th>
                <th className="py-3 px-4">Risk Probability</th>
                <th className="py-3 px-4">Risk Category</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#262626]">
              {rows.slice(0, 5).map((r) => (
                <tr key={r.id} className="hover:bg-[#202020] transition-colors">
                  <td className="py-3 px-4 font-mono font-semibold text-[#D62839]">{r.id}</td>
                  <td className="py-3 px-4 font-mono text-[#A3A3A3]">{r.app}</td>
                  <td className="py-3 px-4 text-[#F5F5F5] font-medium">{r.loan}</td>
                  <td className="py-3 px-4 font-mono font-bold text-[#F5F5F5]">{r.ebmScore}</td>
                  <td className="py-3 px-4 font-mono text-[#A3A3A3]">{r.prob}</td>
                  <td className="py-3 px-4">
                    <span
                      className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[10px] font-bold ${
                        r.risk === 'Low risk'
                          ? 'bg-emerald-950/40 text-emerald-400 border border-emerald-500/30'
                          : r.risk === 'High risk'
                          ? 'bg-[#D62839]/15 text-[#D62839] border border-[#D62839]/30'
                          : r.risk === 'Moderate'
                          ? 'bg-amber-950/40 text-amber-300 border border-amber-500/30'
                          : 'bg-[#202020] text-[#737373]'
                      }`}
                    >
                      {r.risk}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-[#A3A3A3]">{r.status}</td>
                  <td className="py-3 px-4 text-right">
                    <button
                      onClick={() => onNavigate('Explanation Analysis')}
                      className="text-[11px] font-semibold text-[#648CFF] hover:underline"
                    >
                      Explain
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

function AssessmentsView({
  page,
  query,
  setQuery,
  filter,
  setFilter,
  data,
  onNew,
}: {
  page: Page;
  query: string;
  setQuery: (s: string) => void;
  filter: string;
  setFilter: (s: string) => void;
  data: typeof rows;
  onNew: () => void;
}) {
  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <span className="text-[10px] font-bold tracking-widest uppercase text-[#D62839]">
            {page === 'Assessments' ? 'WORKSPACE MANAGEMENT' : 'HISTORICAL LEDGER'}
          </span>
          <h2 className="text-2xl font-black font-['Manrope'] text-[#F5F5F5] mt-0.5">{page}</h2>
          <p className="text-xs text-[#A3A3A3]">
            Comprehensive applicant assessment records with EBM feature attributions.
          </p>
        </div>
        <button
          onClick={onNew}
          className="px-5 py-2.5 rounded-md text-xs font-bold text-white bg-[#D62839] hover:bg-[#E5394B] shadow-md transition-all flex items-center gap-2 self-start sm:self-auto"
        >
          <Plus size={15} />
          <span>New Assessment</span>
        </button>
      </div>

      <div className="p-4 rounded-lg border border-[#262626] bg-[#181818] flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[240px]">
          <Search size={15} className="absolute left-3 top-2.5 text-[#737373]" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by case ID, loan type or applicant ref..."
            className="w-full pl-9 pr-3 py-2 bg-[#101010] border border-[#262626] rounded-md text-xs text-[#F5F5F5] placeholder-[#737373] focus:outline-none focus:border-[#D62839]"
          />
        </div>

        <div className="flex items-center gap-2">
          <select
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            className="px-3 py-2 bg-[#101010] border border-[#262626] rounded-md text-xs text-[#F5F5F5] focus:outline-none focus:border-[#D62839]"
          >
            <option>All statuses</option>
            <option>Completed</option>
            <option>Pending review</option>
            <option>Draft</option>
          </select>

          <button className="px-3 py-2 bg-[#101010] border border-[#262626] rounded-md text-xs text-[#A3A3A3] hover:text-[#F5F5F5] flex items-center gap-1.5">
            <Download size={14} />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      <div className="rounded-lg border border-[#262626] bg-[#181818] overflow-hidden">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-[#262626] bg-[#101010] text-[10px] text-[#737373] uppercase font-semibold">
              <th className="py-3 px-4">Case ID</th>
              <th className="py-3 px-4">Applicant Ref</th>
              <th className="py-3 px-4">Loan Type</th>
              <th className="py-3 px-4">Credit Score</th>
              <th className="py-3 px-4">Risk Probability</th>
              <th className="py-3 px-4">Category</th>
              <th className="py-3 px-4">Status</th>
              <th className="py-3 px-4">Date</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#262626]">
            {data.map((r) => (
              <tr key={r.id} className="hover:bg-[#202020] transition-colors">
                <td className="py-3 px-4 font-mono font-semibold text-[#D62839]">{r.id}</td>
                <td className="py-3 px-4 font-mono text-[#A3A3A3]">{r.app}</td>
                <td className="py-3 px-4 font-medium text-[#F5F5F5]">{r.loan}</td>
                <td className="py-3 px-4 font-mono font-bold text-[#F5F5F5]">{r.ebmScore}</td>
                <td className="py-3 px-4 font-mono text-[#A3A3A3]">{r.prob}</td>
                <td className="py-3 px-4">
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold ${
                      r.risk === 'Low risk'
                        ? 'bg-emerald-950/40 text-emerald-400 border border-emerald-500/30'
                        : r.risk === 'High risk'
                        ? 'bg-[#D62839]/15 text-[#D62839] border border-[#D62839]/30'
                        : r.risk === 'Moderate'
                        ? 'bg-amber-950/40 text-amber-300 border border-amber-500/30'
                        : 'bg-[#202020] text-[#737373]'
                    }`}
                  >
                    {r.risk}
                  </span>
                </td>
                <td className="py-3 px-4 text-[#A3A3A3]">{r.status}</td>
                <td className="py-3 px-4 text-[#737373]">{r.date}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function CustomersView() {
  const customers = [
    { id: 'CUST-901', name: 'Rajesh Varma', pan: 'ABCDE1234F', activeLoans: 2, totalExposure: '₹42,50,000', riskTier: 'Prime (Low Risk)' },
    { id: 'CUST-902', name: 'Meera Iyer', pan: 'FGHIJ5678K', activeLoans: 1, totalExposure: '₹8,20,000', riskTier: 'Near-Prime (Moderate)' },
    { id: 'CUST-903', name: 'Sunil Chawla', pan: 'KLMNO9012P', activeLoans: 3, totalExposure: '₹1,15,00,000', riskTier: 'Subprime (High Risk)' },
    { id: 'CUST-904', name: 'Kavita Nair', pan: 'PQRST3456U', activeLoans: 1, totalExposure: '₹22,00,000', riskTier: 'Prime (Low Risk)' },
  ];

  return (
    <div className="space-y-6">
      <div>
        <span className="text-[10px] font-bold tracking-widest uppercase text-[#D62839]">PORTFOLIO DIRECTORY</span>
        <h2 className="text-2xl font-black font-['Manrope'] text-[#F5F5F5] mt-0.5">Customer Registry</h2>
        <p className="text-xs text-[#A3A3A3]">Manage institutional borrowers and credit profile relationships.</p>
      </div>

      <div className="rounded-lg border border-[#262626] bg-[#181818] overflow-hidden">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-[#262626] bg-[#101010] text-[10px] text-[#737373] uppercase font-semibold">
              <th className="py-3 px-4">Customer ID</th>
              <th className="py-3 px-4">Borrower Name</th>
              <th className="py-3 px-4">PAN Identifier</th>
              <th className="py-3 px-4">Active Facilities</th>
              <th className="py-3 px-4">Total Bank Exposure</th>
              <th className="py-3 px-4">Assigned Risk Tier</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#262626]">
            {customers.map((c) => (
              <tr key={c.id} className="hover:bg-[#202020] transition-colors">
                <td className="py-3 px-4 font-mono font-semibold text-[#648CFF]">{c.id}</td>
                <td className="py-3 px-4 font-bold text-[#F5F5F5]">{c.name}</td>
                <td className="py-3 px-4 font-mono text-[#A3A3A3]">{c.pan}</td>
                <td className="py-3 px-4 text-[#F5F5F5]">{c.activeLoans}</td>
                <td className="py-3 px-4 font-mono text-[#F5F5F5]">{c.totalExposure}</td>
                <td className="py-3 px-4">
                  <span className="text-[11px] font-semibold text-[#A3A3A3]">{c.riskTier}</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function ModelInsightsView({ onNew }: { onNew: () => void }) {
  const models = [
    {
      name: 'Explainable Boosting Machine (EBM-GA2M)',
      version: 'v2.4.1',
      type: 'Generalized Additive Model + Pairwise',
      auc: '88.4%',
      f1: '0.84',
      calibration: 'Brier: 0.089',
      features: 24,
      status: 'Active Underwriting Core',
    },
    {
      name: 'CatBoost Multi-Class Risk Core',
      version: 'v1.8.2',
      type: 'Gradient Boosted Decision Trees',
      auc: '89.1%',
      f1: '0.86',
      calibration: 'Brier: 0.082',
      features: 24,
      status: 'Ensemble Challenger',
    },
    {
      name: 'XGBoost Baseline Classifier',
      version: 'v1.6.0',
      type: 'Tree Ensemble Baseline',
      auc: '87.2%',
      f1: '0.82',
      calibration: 'Brier: 0.096',
      features: 24,
      status: 'Benchmark Reference',
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <span className="text-[10px] font-bold tracking-widest uppercase text-[#D62839]">MODEL GOVERNANCE</span>
        <h2 className="text-2xl font-black font-['Manrope'] text-[#F5F5F5] mt-0.5">Model Architecture & Performance</h2>
        <p className="text-xs text-[#A3A3A3]">
          Detailed calibration and evaluation benchmarks for auditable credit risk models.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {models.map((m) => (
          <div key={m.name} className="p-6 rounded-lg border border-[#262626] bg-[#181818] space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-[#202020] text-[#D62839] border border-[#333333]">
                {m.version}
              </span>
              <span className="text-[10px] font-bold text-emerald-400 bg-emerald-950/40 px-2 py-0.5 rounded border border-emerald-500/30">
                VERIFIED
              </span>
            </div>

            <div>
              <h3 className="text-sm font-bold text-[#F5F5F5]">{m.name}</h3>
              <p className="text-[11px] text-[#737373] mt-0.5">{m.type}</p>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-3 border-t border-[#262626] text-xs">
              <div>
                <span className="text-[10px] text-[#737373] uppercase font-bold block">ROC-AUC</span>
                <span className="text-base font-black font-mono text-[#F5F5F5]">{m.auc}</span>
              </div>
              <div>
                <span className="text-[10px] text-[#737373] uppercase font-bold block">F1-Score</span>
                <span className="text-base font-black font-mono text-[#648CFF]">{m.f1}</span>
              </div>
              <div>
                <span className="text-[10px] text-[#737373] uppercase font-bold block">Calibration</span>
                <span className="text-xs font-mono text-[#A3A3A3]">{m.calibration}</span>
              </div>
              <div>
                <span className="text-[10px] text-[#737373] uppercase font-bold block">Input Features</span>
                <span className="text-xs font-mono text-[#A3A3A3]">{m.features} Factors</span>
              </div>
            </div>

            <div className="pt-2 text-[10px] text-[#737373]">
              Role: <strong className="text-[#A3A3A3]">{m.status}</strong>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function ExplanationAnalysisView({ onNew }: { onNew: () => void }) {
  const featureImpacts = [
    { feature: 'Debt-to-Income (DTI)', weight: +0.32, impact: 'High Risk Contributor' },
    { feature: 'Delinquency in 24m', weight: +0.28, impact: 'High Risk Contributor' },
    { feature: 'Credit Utilization (84%)', weight: +0.21, impact: 'Moderate Risk Contributor' },
    { feature: 'Length of Credit History (9y)', weight: -0.19, impact: 'Protective Factor' },
    { feature: 'Annual Income (₹18.5L)', weight: -0.24, impact: 'Strong Protective Factor' },
    { feature: 'Home Ownership Status', weight: -0.12, impact: 'Protective Factor' },
  ];

  return (
    <div className="space-y-6">
      <div>
        <span className="text-[10px] font-bold tracking-widest uppercase text-[#D62839]">EXPLAINABILITY CORE</span>
        <h2 className="text-2xl font-black font-['Manrope'] text-[#F5F5F5] mt-0.5">
          Feature Attribution & Waterfall Explanation
        </h2>
        <p className="text-xs text-[#A3A3A3]">
          Exact mathematical Shapley attribution values explaining applicant AP-3B88E.
        </p>
      </div>

      <div className="p-6 rounded-lg border border-[#262626] bg-[#181818] space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-[#262626]">
          <div>
            <h3 className="text-sm font-bold text-[#F5F5F5]">Case AP-3B88E · EBM Score: 541 (High Risk)</h3>
            <p className="text-xs text-[#A3A3A3]">Base Probability: 14.2% → Final Risk Probability: 76.2%</p>
          </div>
          <span className="text-xs font-mono font-bold text-[#D62839] bg-[#D62839]/15 border border-[#D62839]/40 px-3 py-1 rounded">
            +62.0% Risk Increase
          </span>
        </div>

        <div className="space-y-3 pt-2">
          {featureImpacts.map((f) => {
            const isRisk = f.weight > 0;
            return (
              <div key={f.feature} className="p-3 rounded-md bg-[#101010] border border-[#262626] flex items-center justify-between">
                <div>
                  <div className="text-xs font-bold text-[#F5F5F5]">{f.feature}</div>
                  <div className="text-[10px] text-[#737373]">{f.impact}</div>
                </div>

                <div className="flex items-center gap-3">
                  <div className="w-32 bg-[#202020] h-2 rounded-full overflow-hidden flex">
                    {isRisk ? (
                      <div className="bg-[#D62839] h-full" style={{ width: `${Math.abs(f.weight) * 200}%` }} />
                    ) : (
                      <div className="bg-emerald-500 h-full" style={{ width: `${Math.abs(f.weight) * 200}%` }} />
                    )}
                  </div>
                  <span
                    className={`font-mono text-xs font-bold w-12 text-right ${
                      isRisk ? 'text-[#D62839]' : 'text-emerald-400'
                    }`}
                  >
                    {isRisk ? `+${f.weight.toFixed(2)}` : f.weight.toFixed(2)}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function WhatIfSimulatorView() {
  const [dti, setDti] = useState(48);
  const [utilization, setUtilization] = useState(78);
  const [delinquencies, setDelinquencies] = useState(2);

  // Recalculated dynamic risk score
  const calculatedRisk = useMemo(() => {
    let base = 25;
    base += dti * 0.6;
    base += utilization * 0.4;
    base += delinquencies * 12;
    return Math.min(Math.round(base), 98);
  }, [dti, utilization, delinquencies]);

  const creditScore = Math.round(900 - calculatedRisk * 4.5);

  return (
    <div className="space-y-6">
      <div>
        <span className="text-[10px] font-bold tracking-widest uppercase text-[#648CFF]">SCENARIO SIMULATION</span>
        <h2 className="text-2xl font-black font-['Manrope'] text-[#F5F5F5] mt-0.5">
          Counterfactual What-If Simulator
        </h2>
        <p className="text-xs text-[#A3A3A3]">
          Adjust actionable applicant attributes to observe simulated shifts in risk probability and underwriting recourse.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
        {/* Controls Column */}
        <div className="md:col-span-7 p-6 rounded-lg border border-[#262626] bg-[#181818] space-y-6">
          <h3 className="text-sm font-bold text-[#F5F5F5]">Simulate Actionable Attributes</h3>

          {/* DTI Slider */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-[#F5F5F5]">Debt-to-Income Ratio (DTI)</span>
              <span className="font-mono font-bold text-[#648CFF]">{dti}%</span>
            </div>
            <input
              type="range"
              min={15}
              max={65}
              value={dti}
              onChange={(e) => setDti(Number(e.target.value))}
              className="w-full accent-[#D62839] cursor-pointer"
            />
            <div className="flex justify-between text-[10px] text-[#737373]">
              <span>15% (Prime)</span>
              <span>40% (Threshold)</span>
              <span>65% (Severe)</span>
            </div>
          </div>

          {/* Utilization Slider */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-[#F5F5F5]">Revolving Credit Utilization</span>
              <span className="font-mono font-bold text-[#648CFF]">{utilization}%</span>
            </div>
            <input
              type="range"
              min={10}
              max={95}
              value={utilization}
              onChange={(e) => setUtilization(Number(e.target.value))}
              className="w-full accent-[#D62839] cursor-pointer"
            />
            <div className="flex justify-between text-[10px] text-[#737373]">
              <span>10% (Optimal)</span>
              <span>30% (Standard)</span>
              <span>95% (Maxed)</span>
            </div>
          </div>

          {/* Delinquency Count */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-[#F5F5F5]">Prior Delinquencies in 24 Months</span>
              <span className="font-mono font-bold text-[#648CFF]">{delinquencies} records</span>
            </div>
            <input
              type="range"
              min={0}
              max={5}
              value={delinquencies}
              onChange={(e) => setDelinquencies(Number(e.target.value))}
              className="w-full accent-[#D62839] cursor-pointer"
            />
          </div>
        </div>

        {/* Real-time Recalculation Scorecard */}
        <div className="md:col-span-5 p-6 rounded-lg border border-[#262626] bg-[#181818] space-y-5 text-center">
          <span className="text-[10px] font-bold tracking-widest uppercase text-[#737373]">
            RECALCULATED OUTCOME
          </span>

          <div>
            <div
              className={`text-5xl font-black font-['Manrope'] ${
                calculatedRisk < 35
                  ? 'text-emerald-400'
                  : calculatedRisk < 65
                  ? 'text-amber-400'
                  : 'text-[#D62839]'
              }`}
            >
              {calculatedRisk}%
            </div>
            <div className="text-xs text-[#A3A3A3] mt-1 font-mono">
              Estimated Credit Score: <strong className="text-[#F5F5F5]">{creditScore}</strong> / 900
            </div>
          </div>

          <div
            className={`p-3 rounded-md text-xs font-bold ${
              calculatedRisk < 35
                ? 'bg-emerald-950/40 text-emerald-400 border border-emerald-500/30'
                : calculatedRisk < 65
                ? 'bg-amber-950/40 text-amber-300 border border-amber-500/30'
                : 'bg-[#D62839]/15 text-[#D62839] border border-[#D62839]/40'
            }`}
          >
            {calculatedRisk < 35
              ? 'RECOMMENDED: AUTOMATED APPROVAL'
              : calculatedRisk < 65
              ? 'RECOMMENDED: UNDERWRITER SECONDARY REVIEW'
              : 'RECOMMENDED: ADVERSE ACTION / DECLINE'}
          </div>

          <p className="text-[11px] text-[#737373] text-left leading-relaxed">
            Minimal Recourse Recommendation: Reducing credit utilization below 30% and paying down DTI
            by 12% would lower risk probability into the automated approval tier.
          </p>
        </div>
      </div>
    </div>
  );
}

function FairnessBiasView() {
  const parityMetrics = [
    { group: 'Gender Demographics', parityScore: '98.2%', status: 'Balanced Parity' },
    { group: 'Geographic Region (Tier 1 vs Tier 3)', parityScore: '94.6%', status: 'Within Tolerance' },
    { group: 'Age Distribution (21-35 vs 50+)', parityScore: '96.1%', status: 'Balanced Parity' },
    { group: 'Income Segment Distribution', parityScore: '95.4%', status: 'Balanced Parity' },
  ];

  return (
    <div className="space-y-6">
      <div>
        <span className="text-[10px] font-bold tracking-widest uppercase text-emerald-400">FAIR LENDING AUDIT</span>
        <h2 className="text-2xl font-black font-['Manrope'] text-[#F5F5F5] mt-0.5">
          Demographic Parity & Bias Auditing
        </h2>
        <p className="text-xs text-[#A3A3A3]">
          Automated algorithmic disparity surveillance ensuring adherence to RBI and Equal Credit Opportunity standards.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {parityMetrics.map((p) => (
          <div key={p.group} className="p-5 rounded-lg border border-[#262626] bg-[#181818] space-y-2">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold text-[#F5F5F5]">{p.group}</h4>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-950/40 text-emerald-400 border border-emerald-500/30">
                {p.status}
              </span>
            </div>
            <div className="text-2xl font-black font-mono text-emerald-400">{p.parityScore}</div>
            <div className="text-[10px] text-[#737373]">Disparity Ratio threshold: &gt; 80.0% (EEOC 4/5ths Rule)</div>
          </div>
        ))}
      </div>
    </div>
  );
}

function BankPoliciesView() {
  return (
    <div className="space-y-6">
      <div>
        <span className="text-[10px] font-bold tracking-widest uppercase text-[#D62839]">PARTNER FEDERATION</span>
        <h2 className="text-2xl font-black font-['Manrope'] text-[#F5F5F5] mt-0.5">Accredited Partner Banks & Underwriting Policies</h2>
        <p className="text-xs text-[#A3A3A3]">
          Dynamic institutional branding and domain verification across verified partner banking networks.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {REGISTERED_BANKS.map((b) => (
          <div key={b.id} className="p-4 rounded-lg border border-[#262626] bg-[#181818] space-y-3">
            <div className="flex items-center justify-between">
              <BankBrandBadge bank={b} size="md" showDomain={false} />
              <span className="text-[10px] font-mono text-[#A3A3A3] bg-[#202020] px-2 py-0.5 rounded border border-[#2e2e2e]">
                {b.code}
              </span>
            </div>
            <div className="pt-2 border-t border-[#262626] text-[11px] text-[#A3A3A3] space-y-1">
              <div>Domain: <strong className="text-emerald-400 font-mono">@{b.domain}</strong></div>
              <div>HRMS Identifier: <strong className="text-[#648CFF] font-mono">{b.hrmsPrefix}-XXXXX</strong></div>
              <div>Headquarters: <span className="text-[#737373]">{b.headquarters}</span></div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function SettingsView({ user, bank }: { user: any; bank: any }) {
  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <span className="text-[10px] font-bold tracking-widest uppercase text-[#737373]">PREFERENCES</span>
        <h2 className="text-2xl font-black font-['Manrope'] text-[#F5F5F5] mt-0.5">Workspace Profile Settings</h2>
        <p className="text-xs text-[#A3A3A3]">Manage verified employee profile credentials and session configurations.</p>
      </div>

      <div className="rounded-lg border border-[#262626] bg-[#181818] p-6 space-y-6">
        <div className="flex items-center gap-4 pb-6 border-b border-[#262626]">
          <div className="w-12 h-12 rounded-md bg-[#202020] border border-[#333333] flex items-center justify-center text-sm font-bold text-[#F5F5F5]">
            {user?.avatar || 'AM'}
          </div>
          <div>
            <h3 className="text-sm font-bold text-[#F5F5F5]">{user?.fullName || 'Alex Morgan'}</h3>
            <p className="text-xs text-[#737373]">{user?.title || 'Senior Credit Risk Analyst'}</p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
          <div>
            <span className="text-[10px] text-[#737373] uppercase font-bold block mb-1">Corporate Email</span>
            <span className="font-mono text-[#F5F5F5]">{user?.email || 'alex.morgan@meridianbank.com'}</span>
          </div>
          <div>
            <span className="text-[10px] text-[#737373] uppercase font-bold block mb-1">Employee ID</span>
            <span className="font-mono text-[#648CFF]">{user?.employeeId || 'MB-04821'}</span>
          </div>
          <div>
            <span className="text-[10px] text-[#737373] uppercase font-bold block mb-1">Bank Affiliation</span>
            <span className="text-[#F5F5F5]">{bank?.name || 'Meridian Commercial Bank'}</span>
          </div>
          <div>
            <span className="text-[10px] text-[#737373] uppercase font-bold block mb-1">Workspace Role</span>
            <span className="text-emerald-400 font-semibold">Authorized Credit Underwriter</span>
          </div>
        </div>

        <div className="pt-4 border-t border-[#262626] flex items-center justify-between text-xs text-[#A3A3A3]">
          <div>
            <strong className="text-[#F5F5F5] block">Two-Stage KYC Verification:</strong>
            <span>Stage 1 Aadhaar KYC & Stage 2 HRMS match verified.</span>
          </div>
          <span className="text-[10px] font-bold text-emerald-400 bg-emerald-950/40 border border-emerald-500/30 px-2 py-0.5 rounded">
            ACTIVE
          </span>
        </div>
      </div>
    </div>
  );
}

function AssessmentModal({
  step,
  setStep,
  onClose,
}: {
  step: number;
  setStep: (n: number) => void;
  onClose: () => void;
}) {
  const names = ['Applicant', 'Financials', 'Employment', 'Loan details', 'Repayment', 'Review'];
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm animate-in fade-in"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="relative max-w-xl w-full rounded-lg border border-[#262626] bg-[#181818] p-6 shadow-2xl">
        <div className="flex items-center justify-between pb-3 border-b border-[#262626]">
          <div>
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#D62839]">
              NEW CREDIT RISK ASSESSMENT
            </span>
            <h3 className="text-base font-extrabold font-['Manrope'] text-[#F5F5F5]">
              {names[step]} Information
            </h3>
          </div>
          <button onClick={onClose} className="text-[#737373] hover:text-[#F5F5F5]">
            <X size={18} />
          </button>
        </div>

        {/* Stepper */}
        <div className="flex items-center justify-between my-5">
          {names.map((n, i) => (
            <div key={n} className="flex flex-col items-center gap-1 text-[10px]">
              <div
                className={`w-6 h-6 rounded-full flex items-center justify-center font-bold text-xs ${
                  i === step
                    ? 'bg-[#D62839] text-white'
                    : i < step
                    ? 'bg-emerald-600 text-white'
                    : 'bg-[#202020] text-[#737373]'
                }`}
              >
                {i < step ? <Check size={12} /> : i + 1}
              </div>
              <span className={i === step ? 'text-[#F5F5F5] font-semibold' : 'text-[#525252]'}>{n}</span>
            </div>
          ))}
        </div>

        {/* Form Body */}
        {step === 5 ? (
          <div className="p-4 rounded-md bg-[#101010] border border-[#262626] text-xs text-[#A3A3A3] space-y-2">
            <strong className="text-[#F5F5F5] block">Ready for EBM Model Inference</strong>
            <p>
              Verify that all borrower demographic and financial inputs are accurate. The explainable AI
              engine will compute individualized feature contribution weights and counterfactual recourse.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3 text-xs">
            <div>
              <label className="text-[#A3A3A3] block mb-1">Field 1</label>
              <input
                type="text"
                placeholder="Enter value..."
                className="w-full px-3 py-2 bg-[#101010] border border-[#262626] rounded-md text-[#F5F5F5] focus:outline-none focus:border-[#D62839]"
              />
            </div>
            <div>
              <label className="text-[#A3A3A3] block mb-1">Field 2</label>
              <input
                type="text"
                placeholder="Enter value..."
                className="w-full px-3 py-2 bg-[#101010] border border-[#262626] rounded-md text-[#F5F5F5] focus:outline-none focus:border-[#D62839]"
              />
            </div>
          </div>
        )}

        {/* Modal Footer */}
        <div className="flex items-center justify-between pt-4 mt-6 border-t border-[#262626]">
          <button
            onClick={step === 0 ? onClose : () => setStep(step - 1)}
            className="text-xs text-[#A3A3A3] hover:text-[#F5F5F5]"
          >
            {step === 0 ? 'Cancel' : 'Back'}
          </button>

          <button
            onClick={() => (step < 5 ? setStep(step + 1) : onClose())}
            className="px-5 py-2 rounded-md text-xs font-bold text-white bg-[#D62839] hover:bg-[#E5394B] shadow-sm flex items-center gap-1.5"
          >
            <span>{step === 5 ? 'Submit for Ingestion' : 'Continue'}</span>
            <ArrowRight size={14} />
          </button>
        </div>
      </div>
    </div>
  );
}
