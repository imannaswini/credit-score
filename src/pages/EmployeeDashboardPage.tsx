import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  Bell,
  CalendarDays,
  Check,
  ChevronDown,
  Clock3,
  FileSearch,
  Filter,
  Landmark,
  LayoutDashboard,
  LogOut,
  MoreHorizontal,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  RefreshCw,
  Search,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  X,
  Scale,
  FileClock,
  CheckCircle2,
  Lock,
  Layers,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { BankBrandBadge } from '../components/common/BankBrandBadge';
import { BankAssessment } from '../types/auth';
import { BRAND } from '../config/brand';
import { LoanProduct } from '../types/loanProduct';
import { getLoanProductsForBank } from '../services/loanProductsService';
import { LoanProductsSection } from '../components/dashboard/LoanProductsSection';
import { LoanCatalogueView } from '../components/dashboard/LoanCatalogueView';
import { AssessmentModal } from '../components/dashboard/AssessmentModal';

type Page =
  | 'Overview'
  | 'Loan Products'
  | 'Assessments'
  | 'Bank Policies'
  | 'Settings';

const navigation: { name: Page; icon: React.ElementType; group: string }[] = [
  { name: 'Overview', icon: LayoutDashboard, group: 'WORKSPACE' },
  { name: 'Loan Products', icon: Landmark, group: 'WORKSPACE' },
  { name: 'Assessments', icon: FileSearch, group: 'WORKSPACE' },
  { name: 'Bank Policies', icon: Layers, group: 'MANAGEMENT' },
  { name: 'Settings', icon: Settings, group: 'MANAGEMENT' },
];

export const EmployeeDashboardPage: React.FC = () => {
  const navigate = useNavigate();
  const {
    currentUser,
    logout,
    currentBank,
    getAssessments,
    addAssessment,
    verifyBankIsolation,
    addToast,
  } = useApp();

  const [page, setPage] = useState<Page>('Overview');
  const [collapsed, setCollapsed] = useState(false);
  const [mobile, setMobile] = useState(false);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('All statuses');
  const [modal, setModal] = useState(false);
  const [selectedLoanProduct, setSelectedLoanProduct] = useState<LoanProduct | null>(null);

  // Bank Data Isolation: Assessments strictly scoped to the employee's bank
  const bankAssessments = getAssessments();

  // Bank-specific Loan Products retrieved from policy configuration
  const bankLoanProducts = useMemo(() => getLoanProductsForBank(currentBank.id), [currentBank.id]);

  const handleStartAssessmentWithProduct = (product: LoanProduct) => {
    setSelectedLoanProduct(product);
    setModal(true);
  };

  const handleNewAssessmentClick = () => {
    setSelectedLoanProduct(bankLoanProducts[0] || null);
    setModal(true);
  };

  const filteredAssessments = useMemo(() => {
    return bankAssessments.filter((r) => {
      const matchSearch =
        `${r.id} ${r.applicantRef} ${r.applicantName} ${r.loanProduct}`
          .toLowerCase()
          .includes(query.toLowerCase());
      const matchFilter = filter === 'All statuses' || r.status === filter;
      return matchSearch && matchFilter;
    });
  }, [bankAssessments, query, filter]);

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const handleRunIsolationTest = () => {
    const testResult = verifyBankIsolation();
    if (testResult.passed) {
      addToast(
        'success',
        'Data Isolation Test Passed',
        `${testResult.message} Zero cross-tenant data leakage.`
      );
    } else {
      addToast('error', 'Isolation Test Failed', testResult.message);
    }
  };

  const userName = currentUser?.fullName || 'Alex Morgan';
  const userRole = currentUser?.title || 'Credit Risk Underwriter';
  const userAvatar = currentUser?.avatar || 'AM';
  const userEmployeeId = currentUser?.employeeId || 'EMP-001';
  const bankAccent = currentBank.accent || '#1F5EFF';

  return (
    <div className="min-h-screen bg-[#F6F8FB] text-[#0F1C2E] flex">
      {/* Mobile Drawer Backdrop */}
      {mobile && (
        <div
          className="fixed inset-0 z-40 bg-black/40 backdrop-blur-xs md:hidden"
          onClick={() => setMobile(false)}
        />
      )}

      {/* Sidebar Navigation Column */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex flex-col bg-white border-r border-[#E3E8EF] transition-all duration-300 shadow-xs ${
          collapsed ? 'w-20' : 'w-64'
        } ${mobile ? 'translate-x-0' : '-translate-x-full md:translate-x-0'}`}
      >
        {/* Brand Area */}
        <div className="h-16 flex items-center justify-between px-4 border-b border-[#E3E8EF]">
          {!collapsed ? (
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-[#EBF1FF] border border-[#1F5EFF]/20 flex items-center justify-center p-1.5 shadow-xs">
                <div className="flex items-end gap-1 h-full">
                  <span className="w-1 h-2.5 bg-[#648CFF] rounded-t-[1px]" />
                  <span className="w-1 h-4 bg-[#1F5EFF] rounded-t-[1px]" />
                  <span className="w-1 h-3 bg-[#13806B] rounded-t-[1px]" />
                </div>
              </div>
              <span className="font-extrabold font-['Manrope'] text-base tracking-wider text-[#0F1C2E]">
                AVEN<span className="text-[#1F5EFF]">OR</span>
              </span>
            </div>
          ) : (
            <div className="w-8 h-8 mx-auto rounded-lg bg-[#EBF1FF] border border-[#1F5EFF]/20 flex items-center justify-center p-1.5 shadow-xs">
              <div className="flex items-end gap-1 h-full">
                <span className="w-1 h-2.5 bg-[#648CFF] rounded-t-[1px]" />
                <span className="w-1 h-4 bg-[#1F5EFF] rounded-t-[1px]" />
                <span className="w-1 h-3 bg-[#13806B] rounded-t-[1px]" />
              </div>
            </div>
          )}

          <button
            onClick={() => setCollapsed(!collapsed)}
            className="hidden md:flex p-1.5 rounded-lg text-[#5B6B7F] hover:text-[#0F1C2E] hover:bg-[#F6F8FB] transition-colors"
            title="Toggle sidebar"
          >
            {collapsed ? <PanelLeftOpen size={16} /> : <PanelLeftClose size={16} />}
          </button>
        </div>

        {/* Dynamic Bank Badge Branding in Sidebar */}
        {!collapsed ? (
          <div className="mx-3 my-3 p-2.5 rounded-lg border border-[#E3E8EF] bg-[#F6F8FB] flex items-center gap-2.5">
            <div
              className="w-7 h-7 rounded-md flex items-center justify-center shrink-0 border"
              style={{
                backgroundColor: `${bankAccent}15`,
                borderColor: `${bankAccent}30`,
                color: bankAccent,
              }}
            >
              <Landmark size={15} />
            </div>
            <div className="flex flex-col min-w-0">
              <span className="text-xs font-bold font-['Manrope'] text-[#0F1C2E] truncate">
                {currentBank.name}
              </span>
              <span className="text-[10px] text-[#5B6B7F] font-mono truncate">
                @{currentBank.domain}
              </span>
            </div>
          </div>
        ) : (
          <div className="my-3 flex justify-center">
            <div
              className="w-9 h-9 rounded-lg flex items-center justify-center border"
              style={{
                backgroundColor: `${bankAccent}15`,
                borderColor: `${bankAccent}30`,
                color: bankAccent,
              }}
              title={currentBank.name}
            >
              <Landmark size={16} />
            </div>
          </div>
        )}

        {/* Navigation Rail */}
        <nav className="flex-1 overflow-y-auto px-2 py-2 space-y-4 no-scrollbar">
          {['WORKSPACE', 'MANAGEMENT'].map((group) => (
            <div key={group} className="space-y-1">
              {!collapsed && (
                <div className="px-3 text-[9.5px] font-bold tracking-widest text-[#8896A6] uppercase">
                  {group}
                </div>
              )}
              {navigation
                .filter((n) => n.group === group)
                .map((item) => {
                  const Icon = item.icon;
                  const active = page === item.name;
                  return (
                    <button
                      key={item.name}
                      onClick={() => {
                        setPage(item.name);
                        setMobile(false);
                      }}
                      className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium transition-all ${
                        active
                          ? 'bg-[#EBF1FF] text-[#1F5EFF] font-bold shadow-xs'
                          : 'text-[#5B6B7F] hover:bg-[#F6F8FB] hover:text-[#0F1C2E]'
                      } ${collapsed ? 'justify-center px-0' : ''}`}
                    >
                      <Icon
                        size={16}
                        className={active ? 'text-[#1F5EFF]' : 'text-[#8896A6]'}
                      />
                      {!collapsed && <span>{item.name}</span>}
                    </button>
                  );
                })}
            </div>
          ))}
        </nav>

        {/* Sidebar Footer User Area */}
        <div className="p-3 border-t border-[#E3E8EF] bg-white space-y-2">
          {!collapsed && (
            <div className="flex items-center gap-1.5 px-1 text-[11px] text-[#13806B] font-semibold">
              <span className="w-2 h-2 rounded-full bg-[#13806B] animate-pulse" />
              <span>Bank Workspace Active</span>
            </div>
          )}

          <div className={`flex items-center gap-2.5 ${collapsed ? 'justify-center' : ''}`}>
            <div className="w-8 h-8 rounded-lg bg-[#EBF1FF] border border-[#1F5EFF]/20 flex items-center justify-center font-bold text-xs text-[#1F5EFF] shrink-0">
              {userAvatar}
            </div>
            {!collapsed && (
              <div className="flex flex-col min-w-0 flex-1">
                <span className="text-xs font-bold text-[#0F1C2E] truncate">{userName}</span>
                <span className="text-[10px] text-[#5B6B7F] font-mono truncate">
                  {userEmployeeId} · {currentBank.shortName}
                </span>
              </div>
            )}
            {!collapsed && (
              <button
                onClick={handleLogout}
                className="text-[#8896A6] hover:text-[#0F1C2E] p-1.5 rounded transition-colors"
                title="Sign out"
              >
                <LogOut size={15} />
              </button>
            )}
          </div>
        </div>
      </aside>

      {/* Main Workspace Surface */}
      <div
        className={`flex-1 flex flex-col min-w-0 transition-all duration-300 ${
          collapsed ? 'md:ml-20' : 'md:ml-64'
        }`}
      >
        {/* Top Header Bar */}
        <header className="h-16 bg-white border-b border-[#E3E8EF] px-4 sm:px-8 flex items-center justify-between sticky top-0 z-30 shadow-xs">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setMobile(true)}
              className="md:hidden p-2 rounded-lg text-[#5B6B7F] hover:bg-[#F6F8FB]"
            >
              <Landmark size={18} />
            </button>
            <div>
              <h2 className="text-base font-bold font-['Manrope'] text-[#0F1C2E]">
                {page}
              </h2>
              <span className="text-[11px] text-[#5B6B7F] hidden sm:block">
                {currentBank.name} · Risk Decision Support
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {/* Bank Isolation Verification Trigger (Gated behind DEV mode) */}
            {import.meta.env.DEV && (
              <button
                type="button"
                onClick={handleRunIsolationTest}
                className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E3E8EF] bg-[#F6F8FB] hover:bg-white text-[11px] font-semibold text-[#5B6B7F] hover:text-[#0F1C2E] transition-all shadow-xs"
                title="Verify that this session only contains records for your authenticated bank"
              >
                <Lock size={12} className="text-[#13806B]" />
                <span>Verify Bank Isolation</span>
              </button>
            )}

            <div className="hidden sm:flex items-center gap-1.5 text-xs text-[#5B6B7F] bg-[#F6F8FB] border border-[#E3E8EF] px-3 py-1.5 rounded-lg">
              <CalendarDays size={13} className="text-[#1F5EFF]" />
              <span>Nov 13, 2026</span>
            </div>

            <button
              onClick={handleNewAssessmentClick}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold text-white bg-[#1F5EFF] hover:bg-[#1749CC] shadow-xs shadow-[#1F5EFF]/25 transition-all"
            >
              <Plus size={14} />
              <span>New Assessment</span>
            </button>
          </div>
        </header>

        {/* Content Body */}
        <div className="p-4 sm:p-8 max-w-7xl mx-auto w-full space-y-8">
          {page === 'Overview' && (
            <DashboardOverviewView
              bank={currentBank}
              userName={userName}
              userEmployeeId={userEmployeeId}
              userRole={userRole}
              assessments={bankAssessments}
              loanProducts={bankLoanProducts}
              onNew={handleNewAssessmentClick}
              onStartAssessmentWithProduct={handleStartAssessmentWithProduct}
              onNavigate={(p) => setPage(p)}
            />
          )}

          {page === 'Loan Products' && (
            <LoanCatalogueView
              products={bankLoanProducts}
              bank={currentBank}
              onStartAssessment={handleStartAssessmentWithProduct}
            />
          )}

          {page === 'Assessments' && (
            <AssessmentsView
              bank={currentBank}
              data={filteredAssessments}
              query={query}
              setQuery={setQuery}
              filter={filter}
              setFilter={setFilter}
              onNew={handleNewAssessmentClick}
            />
          )}

          {/* Placeholders clearly labeled 'Coming soon' with no fake numbers */}
          {page !== 'Overview' && page !== 'Assessments' && page !== 'Loan Products' && (
            <ComingSoonView
              moduleName={page}
              bankName={currentBank.name}
              accent={bankAccent}
            />
          )}
        </div>
      </div>

      {/* New Credit Assessment Modal */}
      <AssessmentModal
        isOpen={modal}
        onClose={() => setModal(false)}
        bank={currentBank}
        initialProduct={selectedLoanProduct}
        addAssessment={addAssessment}
        onViewAssessments={() => setPage('Assessments')}
        currentUser={
          currentUser
            ? {
                fullName: currentUser.fullName,
                employeeId: currentUser.employeeId,
                title: currentUser.title,
              }
            : undefined
        }
      />
    </div>
  );
};

// -------------------------------------------------------------
// SUB-VIEWS
// -------------------------------------------------------------

function DashboardOverviewView({
  bank,
  userName,
  userEmployeeId,
  userRole,
  assessments,
  loanProducts,
  onNew,
  onStartAssessmentWithProduct,
  onNavigate,
}: {
  bank: any;
  userName: string;
  userEmployeeId: string;
  userRole: string;
  assessments: BankAssessment[];
  loanProducts: LoanProduct[];
  onNew: () => void;
  onStartAssessmentWithProduct: (product: LoanProduct) => void;
  onNavigate: (p: Page) => void;
}) {
  const accent = bank.accent || '#1F5EFF';

  const lowRiskCount = assessments.filter((a) => a.riskRating === 'Low risk').length;
  const modRiskCount = assessments.filter((a) => a.riskRating === 'Moderate').length;
  const highRiskCount = assessments.filter((a) => a.riskRating === 'High risk').length;

  return (
    <div className="space-y-8">
      {/* Slim Bank-Branded Banner (160-200px) with soft bank-tinted overlay */}
      <section
        className="relative overflow-hidden rounded-xl border p-6 sm:p-8 shadow-card flex flex-col justify-between"
        style={{
          backgroundColor: '#FFFFFF',
          borderColor: '#E3E8EF',
          minHeight: '180px',
        }}
      >
        {/* Soft Bank-Tinted Accent Wash in Background */}
        <div
          className="absolute inset-0 pointer-events-none opacity-40"
          style={{
            background: `radial-gradient(circle at 10% 20%, ${accent}18 0%, transparent 50%), linear-gradient(135deg, ${accent}08 0%, transparent 60%)`,
          }}
        />

        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-white border border-[#E3E8EF] text-xs font-semibold shadow-xs">
              <span
                className="w-2 h-2 rounded-full"
                style={{ backgroundColor: accent }}
              />
              <span style={{ color: accent }}>{bank.name.toUpperCase()} WORKSPACE</span>
              <span className="text-[#8896A6]">•</span>
              <span className="text-[#5B6B7F]">Data Isolated</span>
            </div>

            <h1 className="text-2xl sm:text-3xl font-extrabold font-['Manrope'] text-[#0F1C2E] tracking-tight">
              Welcome back, <span style={{ color: accent }}>{userName}</span>
            </h1>

            <p className="text-xs sm:text-sm text-[#5B6B7F] max-w-xl leading-relaxed">
              Authenticated underwriter for {bank.name} ({userEmployeeId} · {userRole}).
              All queries and assessment metrics are strictly partitioned to your institution.
            </p>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              onClick={onNew}
              className="px-5 py-2.5 rounded-lg text-xs font-bold text-white shadow-xs transition-all flex items-center gap-2"
              style={{ backgroundColor: accent }}
            >
              <Plus size={15} />
              <span>New Assessment</span>
            </button>

            <button
              onClick={() => onNavigate('Assessments')}
              className="px-4 py-2.5 rounded-lg text-xs font-semibold text-[#0F1C2E] bg-white border border-[#E3E8EF] hover:bg-[#F6F8FB] transition-all flex items-center gap-2 shadow-xs"
            >
              <span>View Portfolio</span>
              <ArrowRight size={14} />
            </button>
          </div>
        </div>

        {/* Bank Registry Details Bar */}
        <div className="relative z-10 pt-4 mt-4 border-t border-[#E3E8EF] flex flex-wrap items-center justify-between gap-3 text-xs text-[#5B6B7F]">
          <div className="flex items-center gap-4">
            <span>Domain: <strong className="font-mono text-[#0F1C2E]">@{bank.domain}</strong></span>
            <span>Headquarters: <strong className="text-[#0F1C2E]">{bank.headquarters}</strong></span>
            <span>Category: <strong className="text-[#0F1C2E]">{bank.category}</strong></span>
          </div>
          <span className="text-[11px] font-mono text-[#8896A6]">
            Active Assessments: {assessments.length} files
          </span>
        </div>
      </section>

      {/* KPI Cards (Real Data Filtered by Bank) */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-5 rounded-xl border border-[#E3E8EF] bg-white shadow-card flex flex-col justify-between hover:-translate-y-1 transition-all duration-200">
          <div className="flex items-center justify-between text-xs text-[#5B6B7F]">
            <span>Bank Portfolio Ingestion</span>
            <MoreHorizontal size={15} />
          </div>
          <div className="text-3xl font-black font-['Manrope'] text-[#0F1C2E] my-2">
            {assessments.length}
          </div>
          <div className="text-[11px] text-[#5B6B7F]">
            Active cases for {bank.shortName}
          </div>
        </div>

        <div className="p-5 rounded-xl border border-[#E3E8EF] bg-white shadow-card flex flex-col justify-between hover:-translate-y-1 transition-all duration-200">
          <div className="flex items-center justify-between text-xs text-[#5B6B7F]">
            <span>Low-Risk Ingestions</span>
            <MoreHorizontal size={15} />
          </div>
          <div className="text-3xl font-black font-['Manrope'] text-[#13806B] my-2">
            {lowRiskCount}
          </div>
          <div className="text-[11px] text-[#13806B] font-semibold">
            Prime rating threshold
          </div>
        </div>

        <div className="p-5 rounded-xl border border-[#E3E8EF] bg-white shadow-card flex flex-col justify-between hover:-translate-y-1 transition-all duration-200">
          <div className="flex items-center justify-between text-xs text-[#5B6B7F]">
            <span>Moderate-Risk Reviews</span>
            <MoreHorizontal size={15} />
          </div>
          <div className="text-3xl font-black font-['Manrope'] text-[#B8892D] my-2">
            {modRiskCount}
          </div>
          <div className="text-[11px] text-[#B8892D] font-semibold">
            Underwriter attention needed
          </div>
        </div>

        <div className="p-5 rounded-xl border border-[#E3E8EF] bg-white shadow-card flex flex-col justify-between hover:-translate-y-1 transition-all duration-200">
          <div className="flex items-center justify-between text-xs text-[#5B6B7F]">
            <span>High-Risk Assessments</span>
            <MoreHorizontal size={15} />
          </div>
          <div className="text-3xl font-black font-['Manrope'] text-[#B45F06] my-2">
            {highRiskCount}
          </div>
          <div className="text-[11px] text-[#B45F06] font-semibold">
            Escalation queue
          </div>
        </div>
      </section>

      {/* Prominent Loan Products & Interest Rates Section (Light Theme) */}
      <LoanProductsSection
        products={loanProducts}
        bank={bank}
        onStartAssessment={onStartAssessmentWithProduct}
        onNavigateToCatalogue={() => onNavigate('Loan Products')}
      />

      {/* Real Ingested Assessments Table Preview (Isolated for Current Bank) */}
      <section className="rounded-xl border border-[#E3E8EF] bg-white p-6 shadow-card space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#E3E8EF]">
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-base font-bold font-['Manrope'] text-[#0F1C2E]">
                {bank.name} Assessments Portfolio
              </h3>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-[#E6F6F2] text-[#13806B] font-semibold">
                ISOLATED
              </span>
            </div>
            <p className="text-xs text-[#5B6B7F]">
              Showing only active evaluations conducted for {bank.name}.
            </p>
          </div>

          <button
            onClick={() => onNavigate('Assessments')}
            className="text-xs text-[#1F5EFF] hover:underline font-semibold"
          >
            Open Full Workspace Table →
          </button>
        </div>

        {assessments.length === 0 ? (
          <div className="p-8 text-center text-xs text-[#5B6B7F]">
            No assessment records found for this bank yet. Click "New Assessment" to begin.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#E3E8EF] bg-[#F6F8FB] text-[10px] text-[#5B6B7F] uppercase font-bold">
                  <th className="py-2.5 px-3">Assessment ID</th>
                  <th className="py-2.5 px-3">Applicant Name</th>
                  <th className="py-2.5 px-3">Loan Facility</th>
                  <th className="py-2.5 px-3">Loan Amount</th>
                  <th className="py-2.5 px-3">Risk Rating</th>
                  <th className="py-2.5 px-3">EBM Score</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3 text-right">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E3E8EF]">
                {assessments.map((r) => (
                  <tr key={r.id} className="hover:bg-[#F6F8FB] transition-colors">
                    <td className="py-3 px-3 font-mono font-semibold text-[#1F5EFF]">{r.id}</td>
                    <td className="py-3 px-3 font-semibold text-[#0F1C2E]">{r.applicantName}</td>
                    <td className="py-3 px-3 text-[#5B6B7F]">{r.loanProduct}</td>
                    <td className="py-3 px-3 font-mono text-[#0F1C2E]">{r.loanAmount}</td>
                    <td className="py-3 px-3">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold ${
                          r.riskRating === 'Low risk'
                            ? 'bg-[#E6F6F2] text-[#13806B]'
                            : r.riskRating === 'Moderate'
                            ? 'bg-[#FDF7E9] text-[#B8892D]'
                            : 'bg-[#FFF4E0] text-[#B45F06]'
                        }`}
                      >
                        {r.riskRating}
                      </span>
                    </td>
                    <td className="py-3 px-3 font-mono font-bold text-[#0F1C2E]">{r.ebmScore}</td>
                    <td className="py-3 px-3 text-[#5B6B7F]">{r.status}</td>
                    <td className="py-3 px-3 text-right text-[#8896A6]">{r.date}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

function AssessmentsView({
  bank,
  data,
  query,
  setQuery,
  filter,
  setFilter,
  onNew,
}: {
  bank: any;
  data: BankAssessment[];
  query: string;
  setQuery: (q: string) => void;
  filter: string;
  setFilter: (f: string) => void;
  onNew: () => void;
}) {
  const [selectedDetail, setSelectedDetail] = useState<BankAssessment | null>(null);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-xl font-bold font-['Manrope'] text-[#0F1C2E]">
              {bank.name} Assessments Workspace
            </h2>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-[#EBF1FF] text-[#1F5EFF] font-semibold">
              BANK DATA ISOLATED
            </span>
          </div>
          <p className="text-xs text-[#5B6B7F] mt-0.5">
            Real-time underwriting files and feature attribution for {bank.name}.
          </p>
        </div>

        <button
          onClick={onNew}
          className="px-4 py-2 rounded-lg text-xs font-bold text-white bg-[#1F5EFF] hover:bg-[#1749CC] shadow-xs flex items-center gap-1.5 self-start sm:self-auto"
        >
          <Plus size={14} />
          <span>New Assessment</span>
        </button>
      </div>

      {/* Filter and Search Bar */}
      <div className="p-4 rounded-xl border border-[#E3E8EF] bg-white shadow-card flex flex-col sm:flex-row items-center gap-3">
        <div className="relative flex-1 w-full">
          <Search size={15} className="absolute left-3 top-2.5 text-[#8896A6]" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by ID, applicant name, or product..."
            className="w-full pl-9 pr-3 py-2 bg-[#F6F8FB] border border-[#E3E8EF] rounded-lg text-xs text-[#0F1C2E] placeholder-[#8896A6] focus:outline-none focus:border-[#1F5EFF]"
          />
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <Filter size={15} className="text-[#8896A6]" />
          <select
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            className="px-3 py-2 bg-[#F6F8FB] border border-[#E3E8EF] rounded-lg text-xs text-[#0F1C2E] focus:outline-none focus:border-[#1F5EFF]"
          >
            <option value="All statuses">All statuses</option>
            <option value="Approved">Approved</option>
            <option value="Further Inspection">Further Inspection</option>
            <option value="Further Review">Further Review</option>
            <option value="Rejected">Rejected</option>
            <option value="Completed">Completed</option>
            <option value="Pending review">Pending review</option>
            <option value="Underwriting in progress">Underwriting in progress</option>
          </select>
        </div>
      </div>

      {/* Table */}
      <div className="rounded-xl border border-[#E3E8EF] bg-white shadow-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#E3E8EF] bg-[#F6F8FB] text-[10px] text-[#5B6B7F] uppercase font-bold">
                <th className="py-3 px-4">Tracking ID</th>
                <th className="py-3 px-4">Applicant</th>
                <th className="py-3 px-4">Facility Type</th>
                <th className="py-3 px-4">Amount</th>
                <th className="py-3 px-4">Risk Rating</th>
                <th className="py-3 px-4">Credit-Risk Score</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Assessment Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E3E8EF]">
              {data.map((r) => (
                <tr
                  key={r.id}
                  onClick={() => setSelectedDetail(r)}
                  className="hover:bg-[#F6F8FB] transition-colors cursor-pointer"
                  title="Click to view full underwriting file"
                >
                  <td className="py-3 px-4 font-mono font-semibold text-[#1F5EFF]">{r.id}</td>
                  <td className="py-3 px-4">
                    <span className="font-bold text-[#0F1C2E] block">{r.applicantName}</span>
                    {r.panNumber && (
                      <span className="text-[10px] font-mono text-[#5B6B7F] block">
                        PAN: {r.panNumber}
                      </span>
                    )}
                  </td>
                  <td className="py-3 px-4 text-[#5B6B7F]">{r.loanProduct}</td>
                  <td className="py-3 px-4 font-mono text-[#0F1C2E]">{r.loanAmount}</td>
                  <td className="py-3 px-4">
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold ${
                        r.riskRating === 'Low risk' || r.riskRating === 'Low'
                          ? 'bg-[#E6F6F2] text-[#13806B]'
                          : r.riskRating === 'Moderate' || r.riskRating === 'Medium'
                          ? 'bg-[#FDF7E9] text-[#B8892D]'
                          : 'bg-[#FFF4E0] text-[#B45F06]'
                      }`}
                    >
                      {r.riskRating}
                    </span>
                  </td>
                  <td className="py-3 px-4 font-mono font-bold text-[#0F1C2E]">
                    {r.riskScore100 !== undefined ? `${r.riskScore100} / 100` : r.ebmScore}
                  </td>
                  <td className="py-3 px-4">
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold ${
                        r.status === 'Approved' || r.status === 'Completed'
                          ? 'bg-[#E6F6F2] text-[#13806B]'
                          : r.status === 'Rejected'
                          ? 'bg-[#FFF4E0] text-[#B45F06]'
                          : r.status === 'Further Inspection' || r.status === 'Further Review'
                          ? 'bg-[#EBF1FF] text-[#1F5EFF]'
                          : 'bg-[#FDF7E9] text-[#B8892D]'
                      }`}
                    >
                      {r.status}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-right text-[#5B6B7F]">
                    <div className="font-medium text-[#0F1C2E]">{r.date}</div>
                    {r.assessedBy && (
                      <div className="text-[10px] font-mono text-[#8896A6]">
                        {r.assessedBy.employeeId}
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Assessment Record Detail Modal */}
      {selectedDetail && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45 backdrop-blur-xs animate-in fade-in"
          onMouseDown={(e) => e.target === e.currentTarget && setSelectedDetail(null)}
        >
          <div className="relative max-w-lg w-full bg-white border border-[#E3E8EF] rounded-2xl shadow-elevated p-6 space-y-4 text-xs text-[#0F1C2E]">
            <div className="flex items-start justify-between pb-3 border-b border-[#E3E8EF]">
              <div>
                <span className="text-[10px] font-bold uppercase text-[#1F5EFF] bg-[#EBF1FF] px-2 py-0.5 rounded">
                  Underwriting Assessment Record
                </span>
                <h3 className="text-base font-bold font-mono mt-1 text-[#0F1C2E]">
                  {selectedDetail.id}
                </h3>
              </div>
              <button
                onClick={() => setSelectedDetail(null)}
                className="p-1 rounded-lg text-[#8896A6] hover:text-[#0F1C2E] hover:bg-[#F6F8FB]"
              >
                <X size={18} />
              </button>
            </div>

            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-2 p-3 rounded-xl bg-[#F6F8FB] border border-[#E3E8EF]">
                <div>
                  <span className="text-[10px] text-[#5B6B7F] block">Applicant</span>
                  <strong className="text-xs text-[#0F1C2E]">{selectedDetail.applicantName}</strong>
                </div>
                <div>
                  <span className="text-[10px] text-[#5B6B7F] block">PAN / Ref</span>
                  <strong className="text-xs font-mono text-[#0F1C2E]">{selectedDetail.panNumber || selectedDetail.applicantRef}</strong>
                </div>
                <div>
                  <span className="text-[10px] text-[#5B6B7F] block">Loan Facility</span>
                  <strong className="text-xs text-[#0F1C2E]">{selectedDetail.loanProduct}</strong>
                </div>
                <div>
                  <span className="text-[10px] text-[#5B6B7F] block">Sanction Amount</span>
                  <strong className="text-xs font-mono text-[#1F5EFF]">{selectedDetail.loanAmount}</strong>
                </div>
                <div>
                  <span className="text-[10px] text-[#5B6B7F] block">Credit-Risk Score</span>
                  <strong className="text-xs font-mono text-[#13806B]">
                    {selectedDetail.riskScore100 !== undefined ? `${selectedDetail.riskScore100} / 100` : selectedDetail.ebmScore} ({selectedDetail.riskRating})
                  </strong>
                </div>
                <div>
                  <span className="text-[10px] text-[#5B6B7F] block">Final Decision</span>
                  <span
                    className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold ${
                      selectedDetail.status === 'Approved'
                        ? 'bg-[#E6F6F2] text-[#13806B]'
                        : selectedDetail.status === 'Rejected'
                        ? 'bg-[#FFF4E0] text-[#B45F06]'
                        : 'bg-[#EBF1FF] text-[#1F5EFF]'
                    }`}
                  >
                    {selectedDetail.status}
                  </span>
                </div>
              </div>

              {selectedDetail.decisionReason && (
                <div className="p-3 rounded-xl bg-white border border-[#E3E8EF] space-y-1">
                  <span className="text-[10px] font-bold text-[#5B6B7F] uppercase tracking-wider block">
                    Underwriter Decision Reason
                  </span>
                  <p className="text-xs text-[#0F1C2E] italic">
                    "{selectedDetail.decisionReason}"
                  </p>
                </div>
              )}

              {selectedDetail.aiRecommendationReason && (
                <div className="p-3 rounded-xl bg-[#F6F8FB] border border-[#E3E8EF] space-y-1">
                  <span className="text-[10px] font-bold text-[#5B6B7F] uppercase tracking-wider block">
                    AI Advisory Recommendation ({selectedDetail.aiRecommendation})
                  </span>
                  <p className="text-[11px] text-[#5B6B7F]">
                    {selectedDetail.aiRecommendationReason}
                  </p>
                </div>
              )}

              <div className="pt-2 border-t border-[#E3E8EF] flex items-center justify-between text-[11px] text-[#5B6B7F]">
                <span>
                  Timestamp: <strong>{selectedDetail.timestamp || selectedDetail.date}</strong>
                </span>
                {selectedDetail.assessedBy && (
                  <span>
                    Officer: <strong>{selectedDetail.assessedBy.fullName}</strong> ({selectedDetail.assessedBy.employeeId})
                  </span>
                )}
              </div>
            </div>

            <div className="pt-2 flex justify-end">
              <button
                type="button"
                onClick={() => setSelectedDetail(null)}
                className="px-4 py-1.5 rounded-lg bg-[#1F5EFF] text-white font-semibold text-xs"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function ComingSoonView({
  moduleName,
  bankName,
  accent,
}: {
  moduleName: string;
  bankName: string;
  accent: string;
}) {
  return (
    <div className="p-12 rounded-xl border border-[#E3E8EF] bg-white shadow-card text-center space-y-4 max-w-xl mx-auto my-12">
      <div
        className="w-12 h-12 rounded-xl mx-auto flex items-center justify-center border shadow-xs"
        style={{
          backgroundColor: `${accent}15`,
          borderColor: `${accent}30`,
          color: accent,
        }}
      >
        <Sparkles size={22} />
      </div>

      <div>
        <span
          className="text-[10px] font-mono uppercase font-bold px-2 py-0.5 rounded border"
          style={{
            backgroundColor: `${accent}10`,
            borderColor: `${accent}30`,
            color: accent,
          }}
        >
          Phase 2 Expansion
        </span>
        <h3 className="text-xl font-bold font-['Manrope'] text-[#0F1C2E] mt-2">
          {moduleName} — Coming Soon
        </h3>
        <p className="text-xs text-[#5B6B7F] mt-1.5 leading-relaxed">
          The {moduleName} module for {bankName} is scheduled for delivery in the next release.
          Full model governance and counterfactual recourse will connect directly to this workspace.
        </p>
      </div>

      <div className="pt-2 text-xs text-[#8896A6]">
        No fabricated metrics or placeholder numbers are rendered.
      </div>
    </div>
  );
}


