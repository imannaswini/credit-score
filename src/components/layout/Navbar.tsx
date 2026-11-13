import React from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { LogIn, UserCheck, LogOut, LayoutDashboard } from 'lucide-react';
import { BrandLogo } from '../common/BrandLogo';
import { useApp } from '../../context/AppContext';
import { BankBrandBadge } from '../common/BankBrandBadge';

export const Navbar: React.FC = () => {
  const { currentUser, logout, currentBank } = useApp();
  const location = useLocation();
  const navigate = useNavigate();

  const isAuthPage = location.pathname === '/login' || location.pathname.startsWith('/register');

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <header className="sticky top-0 z-40 w-full bg-white/95 backdrop-blur-md border-b border-[#E3E8EF] shadow-xs">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
        {/* Brand Logo (kept in one place: here in navbar for general pages, or left panel for split auth pages) */}
        <BrandLogo size="md" />

        {/* Action Controls */}
        <div className="flex items-center gap-3">
          {currentUser ? (
            <div className="flex items-center gap-3">
              {/* Current Employee Bank context indicator */}
              <div className="hidden md:flex items-center gap-2 pl-3 border-l border-[#E3E8EF]">
                <BankBrandBadge bank={currentBank} size="sm" showDomain={false} />
              </div>

              <Link
                to="/dashboard"
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg border border-[#E3E8EF] bg-white text-xs font-semibold text-[#0F1C2E] hover:border-[#1F5EFF] hover:text-[#1F5EFF] shadow-xs transition-all"
              >
                <LayoutDashboard size={14} className="text-[#1F5EFF]" />
                <span>Dashboard</span>
              </Link>

              <button
                type="button"
                onClick={handleLogout}
                className="p-1.5 rounded-lg text-[#5B6B7F] hover:text-[#0F1C2E] hover:bg-[#F6F8FB] transition-colors"
                title="Sign Out"
              >
                <LogOut size={16} />
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2.5">
              <Link
                to="/login"
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                  location.pathname === '/login'
                    ? 'bg-[#EBF1FF] text-[#1F5EFF]'
                    : 'text-[#5B6B7F] hover:text-[#0F1C2E] hover:bg-[#F6F8FB]'
                }`}
              >
                <LogIn size={14} />
                <span>Sign In</span>
              </Link>

              <Link
                to="/register"
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-xs font-bold text-white bg-[#1F5EFF] hover:bg-[#1749CC] shadow-xs shadow-[#1F5EFF]/25 transition-all"
              >
                <UserCheck size={14} />
                <span>Employee Registration</span>
              </Link>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
