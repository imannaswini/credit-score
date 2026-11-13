import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Lock,
  Mail,
  ArrowRight,
  Eye,
  EyeOff,
  AlertCircle,
  Building2,
  Check,
} from 'lucide-react';
import { BrandLogo } from '../components/common/BrandLogo';
import { useApp } from '../context/AppContext';
import { BRAND } from '../config/brand';
import { MOTION_EASE } from '../motion/tokens';

export const CommonSignInPage: React.FC = () => {
  const navigate = useNavigate();
  const { login } = useApp();

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  // Demo accounts strictly gated behind DEV or VITE_DEMO_MODE
  const showDemoAccounts = Boolean(
    import.meta.env.DEV || import.meta.env.VITE_DEMO_MODE === 'true'
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!identifier.trim()) {
      setError('Please enter your registered work email or employee ID.');
      return;
    }
    if (!password) {
      setError('Please enter your master passphrase.');
      return;
    }

    setIsLoading(true);

    setTimeout(() => {
      const result = login(identifier, password);
      setIsLoading(false);

      if (!result.success) {
        setError(result.error || 'Authentication failed. Please verify your credentials.');
        return;
      }

      // Successful login goes straight to the employee's bank-branded dashboard
      navigate('/dashboard');
    }, 500);
  };

  const setDemoAccount = (id: string, pass: string) => {
    setIdentifier(id);
    setPassword(pass);
    setError(null);
  };

  return (
    <div className="min-h-screen bg-[#F6F8FB] text-[#0F1C2E] flex">
      {/* Left Column: Light Architectural Visual (Desktop) */}
      <div className="hidden lg:flex lg:w-5/12 relative overflow-hidden flex-col justify-between p-12 bg-[#0B2A5B] text-white">
        {/* Background photo */}
        <div
          className="absolute inset-0 z-0 bg-cover bg-center pointer-events-none opacity-40 mix-blend-luminosity"
          style={{
            backgroundImage: "url('/images/bank-lobby.jpg')",
          }}
        />
        {/* Deep navy overlay with smooth gradient fall */}
        <div
          className="absolute inset-0 z-0 pointer-events-none"
          style={{
            background:
              'linear-gradient(135deg, rgba(11,42,91,0.92) 0%, rgba(15,28,46,0.85) 60%, rgba(11,42,91,0.95) 100%)',
          }}
        />

        {/* Brand Header */}
        <div className="relative z-10">
          <BrandLogo size="lg" inverse={true} />
        </div>

        {/* Middle Value Proposition */}
        <div className="relative z-10 max-w-sm my-auto py-8">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 border border-white/20 text-xs font-semibold text-blue-200 mb-5">
            <span>Employee Risk Workspace</span>
          </div>

          <h2 className="text-3xl font-extrabold font-['Manrope'] text-white leading-tight mb-4 tracking-tight">
            Transparent, auditable credit assessments for commercial banking.
          </h2>
          <p className="text-xs text-white/80 leading-relaxed mb-6">
            Institutional decision-support portal for loan underwriting and risk analytics.
            Deterministic feature attribution and counterfactual explanations for authorized credit officers.
          </p>

          <div className="space-y-3 pt-6 border-t border-white/15 text-xs text-white/90">
            <div className="flex items-center gap-3">
              <div className="w-5 h-5 rounded-full bg-[#13806B]/20 border border-[#13806B] flex items-center justify-center text-[#2BB89A]">
                <Check size={12} />
              </div>
              <span>Single Sign-On for Accredited Partner Banks</span>
            </div>

            <div className="flex items-center gap-3">
              <div className="w-5 h-5 rounded-full bg-[#1F5EFF]/20 border border-blue-400 flex items-center justify-center text-blue-300">
                <Check size={12} />
              </div>
              <span>Strict Bank-Level Data Isolation</span>
            </div>
          </div>
        </div>

        {/* Bottom Note */}
        <div className="relative z-10 text-[11px] text-white/60 flex items-center justify-between border-t border-white/10 pt-4">
          <span>{BRAND.name} Security Architecture</span>
          <span>Decision-Support System</span>
        </div>
      </div>

      {/* Right Column: Sign In Form Container */}
      <div className="w-full lg:w-7/12 flex items-center justify-center p-6 sm:p-12 lg:p-16 relative overflow-y-auto min-h-screen">
        <div className="w-full max-w-md py-6">
          {/* Mobile Logo */}
          <div className="lg:hidden mb-6 flex justify-center">
            <BrandLogo size="md" />
          </div>

          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25, ease: MOTION_EASE }}
            className="bg-white rounded-xl border border-[#E3E8EF] p-6 sm:p-8 shadow-card"
          >
            <div className="mb-6">
              <h1 className="text-xl sm:text-2xl font-extrabold font-['Manrope'] text-[#0F1C2E] tracking-tight">
                Employee Sign In
              </h1>
              <p className="text-xs text-[#5B6B7F] mt-1">
                Enter your verified corporate email or employee ID to access your bank's workspace.
              </p>
            </div>

            {error && (
              <div className="mb-5 flex items-start gap-2.5 p-3 rounded-lg border border-[#B45F06]/30 bg-[#FFF4E0] text-[#B45F06] text-xs animate-in slide-in-from-top-1">
                <AlertCircle size={16} className="shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              {/* Work Email or Employee ID */}
              <div>
                <label className="block text-xs font-semibold text-[#0F1C2E] mb-1.5">
                  Corporate Work Email or Employee ID <span className="text-[#1F5EFF]">*</span>
                </label>
                <div className="relative rounded-lg shadow-xs">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-[#8896A6]">
                    <Mail size={16} />
                  </div>
                  <input
                    type="text"
                    required
                    value={identifier}
                    onChange={(e) => {
                      setIdentifier(e.target.value);
                      if (error) setError(null);
                    }}
                    placeholder="e.g. name@meridianbank.example or MB-04821"
                    className="block w-full pl-10 pr-3 py-2.5 bg-white border border-[#E3E8EF] rounded-lg text-xs text-[#0F1C2E] placeholder-[#8896A6] focus:outline-none focus:border-[#1F5EFF] focus:ring-2 focus:ring-[#1F5EFF]/20 transition-all"
                  />
                </div>
              </div>

              {/* Password */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-semibold text-[#0F1C2E]">
                    Master Passphrase <span className="text-[#1F5EFF]">*</span>
                  </label>
                  <Link
                    to="/forgot-password"
                    className="text-xs text-[#1F5EFF] hover:underline font-medium"
                  >
                    Forgot passphrase?
                  </Link>
                </div>
                <div className="relative rounded-lg shadow-xs">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-[#8896A6]">
                    <Lock size={16} />
                  </div>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (error) setError(null);
                    }}
                    placeholder="Enter your security passphrase"
                    className="block w-full pl-10 pr-10 py-2.5 bg-white border border-[#E3E8EF] rounded-lg text-xs text-[#0F1C2E] placeholder-[#8896A6] focus:outline-none focus:border-[#1F5EFF] focus:ring-2 focus:ring-[#1F5EFF]/20 transition-all"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute inset-y-0 right-0 pr-3 flex items-center text-[#8896A6] hover:text-[#0F1C2E]"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>

              {/* Remember me */}
              <div className="flex items-center justify-between pt-1">
                <label className="flex items-center gap-2 text-xs text-[#5B6B7F] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    className="rounded border-[#E3E8EF] text-[#1F5EFF] focus:ring-[#1F5EFF]"
                  />
                  <span>Keep me signed in for 12 hours</span>
                </label>
              </div>

              {/* Submit CTA */}
              <div className="pt-2">
                <button
                  type="submit"
                  disabled={isLoading}
                  className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-lg text-xs font-bold text-white bg-[#1F5EFF] hover:bg-[#1749CC] shadow-md shadow-[#1F5EFF]/25 transition-all duration-200 disabled:opacity-50 active:scale-[0.99] focus:outline-none focus:ring-2 focus:ring-[#1F5EFF]"
                >
                  {isLoading ? (
                    <>
                      <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                      <span>Authenticating Credentials...</span>
                    </>
                  ) : (
                    <>
                      <span>Sign In to Bank Workspace</span>
                      <ArrowRight size={14} />
                    </>
                  )}
                </button>
              </div>
            </form>

            {/* Gated Demo Account Selector (DEV only) */}
            {showDemoAccounts && (
              <div className="mt-6 pt-5 border-t border-[#E3E8EF]">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[10px] font-bold text-[#8896A6] uppercase tracking-wider">
                    Demo Employee Accounts (Development Only)
                  </span>
                  <span className="text-[10px] text-[#B8892D] font-mono font-semibold">SANDBOX</span>
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() =>
                      setDemoAccount('alex.morgan@meridianbank.example', 'Passphrase@2026Secure!')
                    }
                    className="p-2.5 rounded-lg border border-[#E3E8EF] bg-[#F6F8FB] hover:border-[#1F5EFF] hover:bg-white transition-all text-left group"
                  >
                    <div className="text-[11px] font-bold text-[#1F5EFF]">Meridian Bank</div>
                    <div className="text-[10px] text-[#0F1C2E] truncate font-medium">Alex Morgan</div>
                    <div className="text-[9px] text-[#8896A6] font-mono">MB-04821</div>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      setDemoAccount('priya.narayanan@pinnacle.example', 'Passphrase@2026Secure!')
                    }
                    className="p-2.5 rounded-lg border border-[#E3E8EF] bg-[#F6F8FB] hover:border-[#13806B] hover:bg-white transition-all text-left group"
                  >
                    <div className="text-[11px] font-bold text-[#13806B]">Pinnacle National</div>
                    <div className="text-[10px] text-[#0F1C2E] truncate font-medium">Priya Narayanan</div>
                    <div className="text-[9px] text-[#8896A6] font-mono">PNB-88421</div>
                  </button>
                </div>
              </div>
            )}

            {/* Bottom Register Prompt */}
            <div className="mt-6 pt-4 border-t border-[#E3E8EF] text-center text-xs text-[#5B6B7F]">
              Not registered yet?{' '}
              <Link to="/register" className="text-[#1F5EFF] font-semibold hover:underline">
                Complete two-step onboarding
              </Link>
            </div>
          </motion.div>
        </div>
      </div>
    </div>
  );
};
