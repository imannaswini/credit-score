import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Menu, X, Lock, ArrowRight } from 'lucide-react';
import { BrandLogo, Button } from '../ui';
import { NavLinkItem } from '../../types/common';

const NAV_LINKS: NavLinkItem[] = [
  { label: 'Capabilities', href: '#features' },
  { label: 'Workflow', href: '#workflow' },
  { label: 'About AVENOR', href: '#about' },
];

export const Navbar: React.FC = () => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  const handleSectionClick = (e: React.MouseEvent<HTMLAnchorElement>, href: string) => {
    setMobileMenuOpen(false);
    if (href.startsWith('#')) {
      e.preventDefault();
      if (location.pathname !== '/') {
        navigate('/');
        setTimeout(() => {
          document.getElementById(href.slice(1))?.scrollIntoView({ behavior: 'smooth' });
        }, 80);
      } else {
        document.getElementById(href.slice(1))?.scrollIntoView({ behavior: 'smooth' });
      }
    }
  };

  return (
    <header className="sticky top-0 z-40 w-full bg-[#FAF9F5]/92 backdrop-blur-md border-b border-[#E2DFD5]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex h-16 items-center justify-between gap-4">
          <Link to="/" className="focus:outline-none" aria-label="AVENOR Home">
            <BrandLogo />
          </Link>

          <nav className="hidden md:flex items-center gap-8" aria-label="Primary navigation">
            {NAV_LINKS.map((item) => (
              <a
                key={item.label}
                href={item.href}
                onClick={(e) => handleSectionClick(e, item.href)}
                className="text-sm font-medium text-[#36453E] hover:text-[#14452F] transition-colors"
              >
                {item.label}
              </a>
            ))}
          </nav>

          <div className="hidden md:flex items-center gap-3">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#F4F2EB] border border-[#E2DFD5] text-[11px] font-medium text-[#5A6962]">
              <Lock className="h-3 w-3 text-[#14452F]" aria-hidden="true" />
              Authorized Bank Staff Only
            </span>
            <Link to="/login">
              <Button variant="ghost" size="sm">
                Employee Sign In
              </Button>
            </Link>
            <Link to="/register">
              <Button
                variant="primary"
                size="sm"
                rightIcon={<ArrowRight className="h-3.5 w-3.5" />}
              >
                Employee Sign Up
              </Button>
            </Link>
          </div>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            className="md:hidden inline-flex items-center justify-center p-2 rounded-lg text-[#111C17] border border-[#E2DFD5] bg-white hover:bg-[#F4F2EB] transition-colors cursor-pointer"
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileMenuOpen}
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {mobileMenuOpen && (
        <div className="md:hidden border-t border-[#E2DFD5] bg-[#FAF9F5]">
          <div className="px-4 py-4 space-y-3">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#F4F2EB] border border-[#E2DFD5] text-[11px] font-medium text-[#5A6962]">
              <Lock className="h-3 w-3 text-[#14452F]" />
              Authorized Bank Personnel Portal
            </div>
            <nav className="flex flex-col space-y-1 pt-1" aria-label="Mobile navigation">
              {NAV_LINKS.map((item) => (
                <a
                  key={item.label}
                  href={item.href}
                  onClick={(e) => handleSectionClick(e, item.href)}
                  className="px-3 py-2 rounded-lg text-sm font-medium text-[#111C17] hover:bg-[#F4F2EB]"
                >
                  {item.label}
                </a>
              ))}
            </nav>
            <div className="pt-2 border-t border-[#E2DFD5] grid grid-cols-2 gap-2.5">
              <Link to="/login" onClick={() => setMobileMenuOpen(false)}>
                <Button variant="outline" size="md" fullWidth>
                  Employee Sign In
                </Button>
              </Link>
              <Link to="/register" onClick={() => setMobileMenuOpen(false)}>
                <Button variant="primary" size="md" fullWidth>
                  Employee Sign Up
                </Button>
              </Link>
            </div>
          </div>
        </div>
      )}
    </header>
  );
};
