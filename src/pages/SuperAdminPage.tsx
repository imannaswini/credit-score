import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ShieldAlert,
  Landmark,
  CheckCircle2,
  Plus,
  ChevronRight,
  Server,
  History,
} from 'lucide-react';
import { BankBrandBadge } from '../components/common/BankBrandBadge';
import { REGISTERED_BANKS } from '../data/mockData';
import { useApp } from '../context/AppContext';

export const SuperAdminPage: React.FC = () => {
  const { registrations, currentUser, addToast } = useApp();
  const [activeTab, setActiveTab] = useState<'BANKS' | 'AUDIT' | 'POLICIES'>('BANKS');

  const totalRegistrations = registrations.length;
  const approvedCount = registrations.filter((r) => r.status === 'APPROVED').length;
  const pendingCount = registrations.filter((r) => r.status === 'PENDING').length;

  return (
    <div className="min-h-screen bg-[#101010] text-[#F5F5F5] flex flex-col selection:bg-[#D62839]/30 selection:text-white">
      {/* Super Admin Top Bar */}
      <div className="border-b border-[#262626] bg-[#181818] px-4 sm:px-6 lg:px-8 py-4">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-md bg-[#202020] border border-[#333333] flex items-center justify-center text-emerald-400">
              <ShieldAlert size={18} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-lg font-extrabold font-['Manrope'] text-[#F5F5F5]">
                  Super Administrator Platform Console
                </h1>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-[#202020] text-emerald-400 border border-[#333333]">
                  SYSTEM GOVERNANCE
                </span>
              </div>
              <p className="text-xs text-[#A3A3A3]">
                Governance Lead:{' '}
                <strong className="text-[#F5F5F5]">
                  {currentUser?.fullName || 'Vikram Mehta'} (Infrastructure & Policy Architect)
                </strong>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <Link
              to="/admin/review"
              className="px-3.5 py-1.5 rounded-md border border-[#262626] bg-[#101010] text-xs text-[#A3A3A3] hover:text-[#F5F5F5] hover:border-[#383838] flex items-center gap-1.5 transition-colors"
            >
              <span>Compliance Queue</span>
              <ChevronRight size={13} />
            </Link>
          </div>
        </div>
      </div>

      <div className="flex-1 max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-8 space-y-8">
        {/* High-Level Global Telemetry Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="p-4 rounded-lg border border-[#262626] bg-[#181818]">
            <div className="text-[10px] uppercase font-bold text-[#737373]">Total Requests</div>
            <div className="text-2xl font-black font-['Manrope'] text-[#F5F5F5] mt-1">
              {totalRegistrations}
            </div>
            <div className="text-[10.5px] text-[#A3A3A3] mt-1">Across 6 federated institutions</div>
          </div>

          <div className="p-4 rounded-lg border border-[#262626] bg-[#181818]">
            <div className="text-[10px] uppercase font-bold text-[#737373]">Approved Officers</div>
            <div className="text-2xl font-black font-['Manrope'] text-emerald-400 mt-1">
              {approvedCount}
            </div>
            <div className="text-[10.5px] text-emerald-400/80 mt-1">Active workspace tokens</div>
          </div>

          <div className="p-4 rounded-lg border border-[#262626] bg-[#181818]">
            <div className="text-[10px] uppercase font-bold text-[#737373]">Pending Review</div>
            <div className="text-2xl font-black font-['Manrope'] text-[#648CFF] mt-1">
              {pendingCount}
            </div>
            <div className="text-[10.5px] text-[#648CFF]/80 mt-1">SLA: 2–4 hours avg</div>
          </div>

          <div className="p-4 rounded-lg border border-[#262626] bg-[#181818]">
            <div className="text-[10px] uppercase font-bold text-[#737373]">Federated Banks</div>
            <div className="text-2xl font-black font-['Manrope'] text-[#D62839] mt-1">
              {REGISTERED_BANKS.length}
            </div>
            <div className="text-[10.5px] text-[#A3A3A3] mt-1">Enforced domain whitelists</div>
          </div>
        </div>

        {/* Console Navigation Tabs */}
        <div className="flex border-b border-[#262626] gap-6 text-xs font-semibold">
          <button
            onClick={() => setActiveTab('BANKS')}
            className={`pb-3 border-b-2 transition-colors flex items-center gap-1.5 ${
              activeTab === 'BANKS'
                ? 'border-[#D62839] text-[#F5F5F5]'
                : 'border-transparent text-[#737373] hover:text-[#A3A3A3]'
            }`}
          >
            <Landmark size={14} />
            <span>Bank Registry & Domains ({REGISTERED_BANKS.length})</span>
          </button>

          <button
            onClick={() => setActiveTab('AUDIT')}
            className={`pb-3 border-b-2 transition-colors flex items-center gap-1.5 ${
              activeTab === 'AUDIT'
                ? 'border-[#D62839] text-[#F5F5F5]'
                : 'border-transparent text-[#737373] hover:text-[#A3A3A3]'
            }`}
          >
            <History size={14} />
            <span>Immutable Verification Audit Trail</span>
          </button>

          <button
            onClick={() => setActiveTab('POLICIES')}
            className={`pb-3 border-b-2 transition-colors flex items-center gap-1.5 ${
              activeTab === 'POLICIES'
                ? 'border-[#D62839] text-[#F5F5F5]'
                : 'border-transparent text-[#737373] hover:text-[#A3A3A3]'
            }`}
          >
            <Server size={14} />
            <span>System Policies & 3-Attempt Engine</span>
          </button>
        </div>

        {/* Tab 1: Bank Registry */}
        {activeTab === 'BANKS' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-[#F5F5F5]">Registered Partner Institutions</h3>
                <p className="text-xs text-[#A3A3A3]">
                  Each institution requires a single official email domain and strict HRMS format prefix.
                </p>
              </div>

              <button
                type="button"
                onClick={() =>
                  addToast(
                    'info',
                    'Enterprise Bank Onboarding',
                    'To add a new scheduled bank, submit a cryptographic certificate to the federation ledger.'
                  )
                }
                className="px-3.5 py-1.5 rounded-md text-xs font-bold text-white bg-[#D62839] hover:bg-[#E5394B] shadow-sm flex items-center gap-1.5"
              >
                <Plus size={13} />
                <span>Register Additional Bank</span>
              </button>
            </div>

            <div className="rounded-lg border border-[#262626] bg-[#181818] overflow-hidden">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#262626] bg-[#101010] text-[10px] text-[#737373] uppercase font-semibold">
                    <th className="py-3 px-4">Bank Name & Symbol</th>
                    <th className="py-3 px-4">Official Whitelisted Domain</th>
                    <th className="py-3 px-4">HRMS Prefix</th>
                    <th className="py-3 px-4">Headquarters</th>
                    <th className="py-3 px-4">Category</th>
                    <th className="py-3 px-4 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#262626]">
                  {REGISTERED_BANKS.map((b) => (
                    <tr key={b.id} className="hover:bg-[#202020] transition-colors">
                      <td className="py-3 px-4">
                        <BankBrandBadge bank={b} size="sm" showDomain={false} />
                      </td>
                      <td className="py-3 px-4 font-mono text-emerald-400">@{b.domain}</td>
                      <td className="py-3 px-4 font-mono text-[#648CFF]">{b.hrmsPrefix}-XXXXX</td>
                      <td className="py-3 px-4 text-[#A3A3A3]">{b.headquarters}</td>
                      <td className="py-3 px-4 text-[#F5F5F5]">{b.category}</td>
                      <td className="py-3 px-4 text-right">
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold bg-emerald-950/40 border border-emerald-500/30 text-emerald-400">
                          <CheckCircle2 size={10} /> Active
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Tab 2: Audit Trail */}
        {activeTab === 'AUDIT' && (
          <div className="rounded-lg border border-[#262626] bg-[#181818] p-5 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-[#262626]">
              <div>
                <h3 className="text-sm font-bold text-[#F5F5F5]">Digital Identity Verification Audit Trail</h3>
                <p className="text-xs text-[#A3A3A3]">
                  Cryptographically hashed event sequence. Compliant with IT Act 2000 Section 65B.
                </p>
              </div>
              <span className="text-[10px] font-mono text-[#737373]">AUDIT HASH: SHA-256</span>
            </div>

            <div className="space-y-2.5">
              {registrations.map((rec) => (
                <div
                  key={rec.id}
                  className="p-3 rounded-md border border-[#262626] bg-[#101010] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                >
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[#D62839] font-semibold">{rec.id}</span>
                      <span className="text-[#333333]">·</span>
                      <span className="text-[#F5F5F5] font-medium">{rec.fullName}</span>
                      <span className="text-[#333333]">·</span>
                      <span className="text-[#A3A3A3]">{rec.bankName}</span>
                    </div>
                    <div className="text-[11px] text-[#737373] font-mono">
                      Aadhaar: •••• {rec.aadhaarLast4} · Domain: @{rec.workEmail.split('@')[1]} · Attempts: {rec.verificationAttempts}/3
                    </div>
                  </div>

                  <div className="text-right flex items-center sm:flex-col sm:items-end justify-between gap-1">
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                        rec.status === 'APPROVED'
                          ? 'bg-emerald-950/40 text-emerald-400 border border-emerald-500/30'
                          : rec.status === 'REJECTED'
                          ? 'bg-[#D62839]/15 text-[#D62839] border border-[#D62839]/30'
                          : rec.status === 'RESUBMISSION_REQUIRED'
                          ? 'bg-amber-950/40 text-amber-300 border border-amber-500/30'
                          : 'bg-[#202020] text-[#648CFF] border border-[#333333]'
                      }`}
                    >
                      {rec.status.replace('_', ' ')}
                    </span>
                    <span className="text-[10px] text-[#737373] font-mono">{rec.submittedAt}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Tab 3: System Policies */}
        {activeTab === 'POLICIES' && (
          <div className="rounded-lg border border-[#262626] bg-[#181818] p-6 space-y-6">
            <div>
              <h3 className="text-sm font-bold text-[#F5F5F5]">System Security & Escalation Rules</h3>
              <p className="text-xs text-[#A3A3A3]">
                Governing parameter configurations for employee identity attestation.
              </p>
            </div>

            <div className="space-y-4">
              <div className="p-4 rounded-md border border-[#262626] bg-[#101010] flex items-center justify-between">
                <div>
                  <h4 className="text-xs font-semibold text-[#F5F5F5]">
                    Failed Employee ID Attempt Limit
                  </h4>
                  <p className="text-[11px] text-[#A3A3A3] mt-0.5">
                    Maximum automated verification attempts allowed before mandatory routing to Compliance Review.
                  </p>
                </div>
                <span className="font-mono text-sm font-bold text-[#D62839] bg-[#181818] border border-[#262626] px-3 py-1 rounded">
                  3 Attempts
                </span>
              </div>

              <div className="p-4 rounded-md border border-[#262626] bg-[#101010] flex items-center justify-between">
                <div>
                  <h4 className="text-xs font-semibold text-[#F5F5F5]">
                    UIDAI Mock Verification Adapter
                  </h4>
                  <p className="text-[11px] text-[#A3A3A3] mt-0.5">
                    Provides compliant e-KYC response tokens without exposing real Aadhaar numbers or biometrics.
                  </p>
                </div>
                <span className="font-mono text-xs font-bold text-emerald-400 bg-emerald-950/40 border border-emerald-500/30 px-2.5 py-1 rounded">
                  Enabled (Sandbox)
                </span>
              </div>

              <div className="p-4 rounded-md border border-[#262626] bg-[#101010] flex items-center justify-between">
                <div>
                  <h4 className="text-xs font-semibold text-[#F5F5F5]">
                    Passphrase Minimum Length Rule
                  </h4>
                  <p className="text-[11px] text-[#A3A3A3] mt-0.5">
                    Requires at least 12 characters and supports dictionary attack prevention with spaces.
                  </p>
                </div>
                <span className="font-mono text-sm font-bold text-[#648CFF] bg-[#181818] border border-[#262626] px-3 py-1 rounded">
                  12+ Characters
                </span>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
