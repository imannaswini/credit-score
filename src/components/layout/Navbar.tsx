import React from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ShieldCheck, LogIn, UserCheck, LogOut, LayoutDashboard, ChevronRight } from 'lucide-react';
import { BrandLogo } from '../common/BrandLogo';
import { useApp } from '../../context/AppContext';

export const Navbar: React.FC = () => {
  const { currentUser, logout } = useApp();
  const location = useLocation();
  const navigate = useNavigate();

  const getDashboardPath = () => {
    if (!currentUser) return '/login';
    if (currentUser.role === 'admin') return '/admin/review';
    if (currentUser.role === 'superadmin') return '/superadmin';
    return '/employee/dashboard';
  };

  return (
    <header className="sticky top-0 z-40 w-full border-b border-[#262626] bg-[#101010]/95 backdrop-blur-md">
      {/* Top telemetry ticker */}
      <div className="hidden md:flex items-center justify-between px-6 py-1.5 bg-[#181818] border-b border-[#262626] text-[10px] text-[#A3A3A3]">
        <div className="flex items-center gap-2">
          <span className="flex items-center gap-1.5 text-emerald-400 font-semibold tracking-wider">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
            COMPLIANCE VERIFIED
          </span>
          <span className="text-[#333333]">|</span>
          <span>Interpretable Machine Learning Architecture · ISO/IEC 42001 Audited</span>
        </div>
        <div className="flex items-center gap-4">
          <span className="text-[#737373]">Federated Banking Network</span>
          <span className="text-[#333333]">·</span>
          <Link
            to="/register/status"
            className="text-[#648CFF] hover:text-[#7B9EFF] transition-colors flex items-center gap-1 font-medium"
          >
            Track Registration Status
            <ChevronRight size={11} />
          </Link>
        </div>
      </div>

      {/* Main navigation bar */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
        <BrandLogo size="md" />

        {/* Center / Right Nav Items */}
        <div className="flex items-center gap-4 md:gap-7">
          <nav className="hidden lg:flex items-center gap-7 text-xs font-medium text-[#A3A3A3]">
            <Link
              to="/"
              className={`hover:text-[#F5F5F5] transition-colors ${
                location.pathname === '/' ? 'text-[#F5F5F5] font-semibold' : ''
              }`}
            >
              Overview
            </Link>
            <Link
              to="/register/status"
              className={`hover:text-[#F5F5F5] transition-colors ${
                location.pathname === '/register/status' ? 'text-[#F5F5F5] font-semibold' : ''
              }`}
            >
              Application Tracking
            </Link>
            <a
              href="#governance"
              onClick={(e) => {
                if (location.pathname !== '/') {
                  navigate('/#governance');
                }
              }}
              className="hover:text-[#F5F5F5] transition-colors"
            >
              Model Governance
            </a>
            <a
              href="#registered-banks"
              onClick={(e) => {
                if (location.pathname !== '/') {
                  navigate('/#registered-banks');
                }
              }}
              className="hover:text-[#F5F5F5] transition-colors"
            >
              Partner Banks
            </a>
          </nav>

          {/* User state / Action Buttons */}
          <div className="flex items-center gap-3">
            {currentUser ? (
              <div className="flex items-center gap-3">
                <Link
                  to={getDashboardPath()}
                  className="flex items-center gap-2 px-3.5 py-1.5 rounded-md border border-[#333333] bg-[#202020] text-[#F5F5F5] text-xs font-medium hover:border-[#D62839]/60 hover:bg-[#282828] transition-all"
                >
                  <LayoutDashboard size={14} className="text-[#D62839]" />
                  <span>
                    {currentUser.role === 'admin'
                      ? 'Compliance Review'
                      : currentUser.role === 'superadmin'
                      ? 'Platform Console'
                      : 'Risk Workspace'}
                  </span>
                </Link>

                <div className="hidden sm:flex items-center gap-2.5 pl-2 border-l border-[#262626]">
                  <div className="w-7 h-7 rounded-md bg-[#202020] border border-[#333333] flex items-center justify-center text-xs font-bold text-[#F5F5F5]">
                    {currentUser.avatar || 'U'}
                  </div>
                  <div className="flex flex-col">
                    <span className="text-[11px] font-semibold text-[#F5F5F5] truncate max-w-[110px]">
                      {currentUser.fullName}
                    </span>
                    <span className="text-[9px] uppercase tracking-wider text-[#648CFF] font-medium">
                      {currentUser.role}
                    </span>
                  </div>
                </div>

                <button
                  onClick={logout}
                  className="p-1.5 rounded-md text-[#737373] hover:text-[#D62839] hover:bg-[#181818] transition-colors"
                  title="Sign Out"
                  aria-label="Sign Out"
                >
                  <LogOut size={16} />
                </button>
              </div>
            ) : (
              <>
                <Link
                  to="/register/stage-1"
                  className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md text-xs font-medium text-[#F5F5F5] border border-[#333333] bg-[#181818] hover:bg-[#202020] hover:border-[#404040] transition-all"
                >
                  <UserCheck size={14} className="text-[#648CFF]" />
                  <span>Employee Registration</span>
                </Link>

                {/* Netflix-inspired Crimson Sign In CTA Button */}
                <Link
                  to="/login"
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-md text-xs font-bold text-white bg-[#D62839] hover:bg-[#E5394B] shadow-md shadow-[#D62839]/25 transition-all duration-200"
                >
                  <LogIn size={14} />
                  <span>Sign In</span>
                </Link>
              </>
            )}
          </div>
        </div>
      </div>
    </header>
  );
};
