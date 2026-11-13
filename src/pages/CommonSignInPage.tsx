import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Lock,
  Mail,
  ArrowRight,
  Eye,
  EyeOff,
  ShieldCheck,
  AlertCircle,
} from 'lucide-react';
import { BrandLogo } from '../components/common/BrandLogo';
import { useApp } from '../context/AppContext';

export const CommonSignInPage: React.FC = () => {
  const navigate = useNavigate();
  const { login } = useApp();

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!identifier.trim()) {
      setError('Please enter your registered work email or employee ID.');
      return;
    }
    if (!password) {
      setError('Please enter your password.');
      return;
    }

    setIsLoading(true);

    // Simulate authenticating against banking identity directory
    setTimeout(() => {
      const result = login(identifier, password);
      setIsLoading(false);

      if (!result.success) {
        setError(result.error || 'Authentication failed. Please verify your credentials.');
        return;
      }

      // Role-based redirection without exposing role dropdown!
      if (result.role === 'admin') {
        navigate('/admin/review');
      } else if (result.role === 'superadmin') {
        navigate('/superadmin');
      } else {
        navigate('/employee/dashboard');
      }
    }, 600);
  };

  // Helper buttons to quick-fill authentic test profiles for evaluation
  const setDemoAccount = (id: string, pass: string) => {
    setIdentifier(id);
    setPassword(pass);
    setError(null);
  };

  return (
    <div className="min-h-screen bg-[#101010] text-[#F5F5F5] flex flex-col justify-center py-12 px-4 sm:px-6 lg:px-8 relative selection:bg-[#D62839]/30 selection:text-white">
      {/* Background architectural ambient glow */}
      <div
        className="absolute inset-0 z-0 bg-cover bg-center pointer-events-none opacity-15 filter brightness-50 contrast-125"
        style={{
          backgroundImage:
            "url('https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?auto=format&fit=crop&w=2000&q=85')",
        }}
      />
      <div className="absolute inset-0 z-0 bg-gradient-to-t from-[#101010] via-[#101010]/95 to-[#101010]/80 pointer-events-none" />

      <div className="sm:mx-auto sm:w-full sm:max-w-md relative z-10 text-center">
        <div className="inline-block mb-3">
          <BrandLogo size="lg" />
        </div>
        <h2 className="text-2xl font-extrabold font-['Manrope'] tracking-tight text-[#F5F5F5] mt-1">
          Sign In to CREDITIQ
        </h2>
        <p className="mt-1 text-xs text-[#A3A3A3]">
          Single unified gateway for Bank Analysts, Compliance Reviewers & Administrators.
        </p>
      </div>

      <div className="mt-7 sm:mx-auto sm:w-full sm:max-w-md relative z-10">
        <div className="rounded-lg border border-[#262626] bg-[#181818] py-8 px-6 sm:px-10 shadow-2xl">
          {error && (
            <div className="mb-6 flex items-start gap-3 p-3.5 rounded-md border border-[#D62839]/40 bg-[#D62839]/10 text-[#F5F5F5] text-xs leading-relaxed">
              <AlertCircle size={16} className="shrink-0 mt-0.5 text-[#D62839]" />
              <div>
                <strong className="font-semibold block text-[#D62839]">Authentication Error</strong>
                <span>{error}</span>
              </div>
            </div>
          )}

          <form className="space-y-5" onSubmit={handleSubmit}>
            {/* Work Email / Employee ID */}
            <div>
              <label
                htmlFor="identifier"
                className="block text-xs font-semibold text-[#F5F5F5] mb-1.5"
              >
                Registered Work Email or Employee ID
              </label>
              <div className="relative rounded-md shadow-sm">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-[#737373]">
                  <Mail size={16} />
                </div>
                <input
                  id="identifier"
                  name="identifier"
                  type="text"
                  autoComplete="username"
                  required
                  value={identifier}
                  onChange={(e) => {
                    setIdentifier(e.target.value);
                    if (error) setError(null);
                  }}
                  placeholder="name@bank.com or MB-04821"
                  className="block w-full pl-10 pr-3 py-2.5 bg-[#101010] border border-[#262626] rounded-md text-xs text-[#F5F5F5] placeholder-[#737373] focus:outline-none focus:border-[#D62839] transition-all"
                />
              </div>
              <span className="text-[10px] text-[#737373] mt-1 block">
                Accepts corporate bank work email (@meridianbank.com, @hdfcbank.com, etc.) or Employee ID.
              </span>
            </div>

            {/* Password */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label
                  htmlFor="password"
                  className="block text-xs font-semibold text-[#F5F5F5]"
                >
                  Password
                </label>
                <Link
                  to="/forgot-password"
                  className="text-[11px] font-medium text-[#648CFF] hover:text-[#7B9EFF] transition-colors"
                >
                  Forgot Password?
                </Link>
              </div>
              <div className="relative rounded-md shadow-sm">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-[#737373]">
                  <Lock size={16} />
                </div>
                <input
                  id="password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (error) setError(null);
                  }}
                  placeholder="Enter your security passphrase"
                  className="block w-full pl-10 pr-10 py-2.5 bg-[#101010] border border-[#262626] rounded-md text-xs text-[#F5F5F5] placeholder-[#737373] focus:outline-none focus:border-[#D62839] transition-all"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute inset-y-0 right-0 pr-3 flex items-center text-[#737373] hover:text-[#F5F5F5]"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            {/* Remember Me */}
            <div className="flex items-center justify-between">
              <label className="flex items-center gap-2 cursor-pointer select-none">
                <input
                  id="remember-me"
                  name="remember-me"
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="w-4 h-4 rounded border-[#262626] bg-[#101010] text-[#D62839] accent-[#D62839]"
                />
                <span className="text-xs text-[#A3A3A3]">Remember this workstation</span>
              </label>

              <div className="flex items-center gap-1 text-[10px] text-[#737373] font-mono">
                <ShieldCheck size={12} className="text-emerald-400" />
                <span>TLS 1.3 / EAL4+</span>
              </div>
            </div>

            {/* Sign In Button */}
            <div>
              <button
                type="submit"
                disabled={isLoading}
                className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-md text-xs font-bold text-white bg-[#D62839] hover:bg-[#E5394B] shadow-xl shadow-[#D62839]/25 transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed active:scale-[0.99]"
              >
                {isLoading ? (
                  <>
                    <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    <span>Authenticating Identity...</span>
                  </>
                ) : (
                  <>
                    <span>Sign In</span>
                    <ArrowRight size={14} />
                  </>
                )}
              </button>
            </div>
          </form>

          {/* Quick-Fill Demonstration Profiles for Fast Review */}
          <div className="mt-8 pt-6 border-t border-[#262626]">
            <div className="flex items-center justify-between mb-2.5">
              <span className="text-[10px] font-semibold tracking-wider uppercase text-[#A3A3A3]">
                Evaluation Demo Accounts
              </span>
              <span className="text-[9px] text-[#737373]">Click to auto-fill</span>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() =>
                  setDemoAccount('alex.morgan@meridianbank.com', 'Passphrase@2026Secure!')
                }
                className="p-2 rounded-md border border-[#2a2a2a] bg-[#202020] hover:border-[#648CFF]/50 hover:bg-[#282828] transition-all text-left"
              >
                <div className="text-[11px] font-semibold text-[#648CFF]">Employee</div>
                <div className="text-[9.5px] text-[#F5F5F5] truncate">Alex Morgan</div>
                <div className="text-[8.5px] text-[#737373] font-mono">Meridian Bank</div>
              </button>

              <button
                type="button"
                onClick={() =>
                  setDemoAccount('sarah.chen@creditiq.internal', 'Passphrase@2026Secure!')
                }
                className="p-2 rounded-md border border-[#2a2a2a] bg-[#202020] hover:border-[#D62839]/50 hover:bg-[#282828] transition-all text-left"
              >
                <div className="text-[11px] font-semibold text-[#D62839]">Compliance</div>
                <div className="text-[9.5px] text-[#F5F5F5] truncate">Sarah Chen</div>
                <div className="text-[8.5px] text-[#737373] font-mono">Review Queue</div>
              </button>

              <button
                type="button"
                onClick={() =>
                  setDemoAccount('vikram.mehta@creditiq.internal', 'Passphrase@2026Secure!')
                }
                className="p-2 rounded-md border border-[#2a2a2a] bg-[#202020] hover:border-emerald-500/50 hover:bg-[#282828] transition-all text-left"
              >
                <div className="text-[11px] font-semibold text-emerald-400">Super Admin</div>
                <div className="text-[9.5px] text-[#F5F5F5] truncate">Vikram Mehta</div>
                <div className="text-[8.5px] text-[#737373] font-mono">Governance</div>
              </button>
            </div>
          </div>

          {/* Registration link */}
          <div className="mt-6 text-center text-xs text-[#A3A3A3]">
            <span>New banking employee? </span>
            <Link
              to="/register/stage-1"
              className="font-semibold text-[#D62839] hover:text-[#E5394B] transition-colors"
            >
              Start Two-Stage Verification
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
};
