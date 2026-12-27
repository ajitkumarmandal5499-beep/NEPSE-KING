import React, { useState } from 'react';
import { ShieldCheck, X } from 'lucide-react';
import type { UserSession } from '../types/market';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAuthenticated: (token: string, user: UserSession) => void;
  currentUser: UserSession | null;
  onLogout: () => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  onClose,
  onAuthenticated,
  currentUser,
  onLogout,
}) => {
  const [mode, setMode] = useState<'login' | 'register' | 'otp' | 'reset'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [otp, setOtp] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

    if (mode === 'reset') {
      setNotice('Password reset requires a configured SMTP/SMS gateway in production deployment.');
      return;
    }

    setLoading(true);
    try {
      if (mode === 'register') {
        const res = await fetch('/api/auth/register', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name, email, phone: phone || undefined, password }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Registration failed');
        onAuthenticated(data.token, data.user);
        setNotice(data.previewOtpNotice || 'Account created. Enter the 6-digit OTP to verify.');
        setMode('otp');
      } else if (mode === 'login') {
        const res = await fetch('/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, password }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Sign in failed');
        onAuthenticated(data.token, data.user);
        onClose();
      } else if (mode === 'otp') {
        const res = await fetch('/api/auth/verify-otp', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: currentUser?.email || email, code: otp }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Invalid OTP');
        setNotice('Account verified successfully.');
        setTimeout(onClose, 700);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Request failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Account authentication"
    >
      <div className="w-full max-w-md rounded-xl border border-[#243554] bg-[#111A2E] p-6">
        <div className="flex items-start justify-between gap-4 mb-5">
          <div>
            <h2 className="text-lg font-semibold text-[#F1F5F9]">
              {currentUser && mode !== 'otp'
                ? 'Account Session'
                : mode === 'register'
                  ? 'Create Account'
                  : mode === 'otp'
                    ? 'Verify OTP'
                    : mode === 'reset'
                      ? 'Reset Password'
                      : 'Sign in to NEPSE PRO'}
            </h2>
            <p className="text-xs text-[#94A3B8] mt-1">
              Passwords are hashed server-side with scrypt. Session tokens remain in memory only.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-md text-[#94A3B8] hover:text-white hover:bg-[#1A2742]"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {currentUser && mode !== 'otp' ? (
          <div className="space-y-4">
            <div className="rounded-lg border border-[#1E2D47] bg-[#0E1628] p-4 space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-[#94A3B8]">Name</span>
                <span className="text-[#F1F5F9] font-medium">{currentUser.name}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#94A3B8]">Email</span>
                <span className="text-[#E6EDF7] font-mono text-xs">{currentUser.email}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#94A3B8]">Role</span>
                <span className="text-[#38BDF8] capitalize">{currentUser.role}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#94A3B8]">Plan</span>
                <span className="text-[#E6EDF7]">{currentUser.plan}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#94A3B8]">Verification</span>
                <span className={currentUser.verified ? 'text-[#22C55E]' : 'text-[#F59E0B]'}>
                  {currentUser.verified ? 'Verified' : 'Pending OTP'}
                </span>
              </div>
            </div>
            <div className="flex gap-2">
              {!currentUser.verified && (
                <button
                  type="button"
                  onClick={() => {
                    setEmail(currentUser.email);
                    setMode('otp');
                  }}
                  className="flex-1 py-2.5 px-4 rounded-lg bg-[#1A2742] hover:bg-[#243554] text-sm font-medium text-[#E6EDF7] transition-colors"
                >
                  Verify OTP
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  onLogout();
                  onClose();
                }}
                className="flex-1 py-2.5 px-4 rounded-lg bg-[#EF4444]/15 hover:bg-[#EF4444]/25 text-sm font-medium text-[#F87171] border border-[#EF4444]/30 transition-colors"
              >
                Sign Out
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-3.5">
            {mode === 'register' && (
              <div>
                <label className="block text-xs text-[#94A3B8] mb-1">Full Name</label>
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full rounded-lg border border-[#243554] bg-[#0E1628] px-3 py-2 text-sm text-[#F1F5F9]"
                  placeholder="Aarav Shrestha"
                />
              </div>
            )}

            {mode !== 'otp' && (
              <div>
                <label className="block text-xs text-[#94A3B8] mb-1">Email Address</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full rounded-lg border border-[#243554] bg-[#0E1628] px-3 py-2 text-sm text-[#F1F5F9]"
                  placeholder="you@example.com"
                />
              </div>
            )}

            {mode === 'register' && (
              <div>
                <label className="block text-xs text-[#94A3B8] mb-1">Phone (optional)</label>
                <input
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full rounded-lg border border-[#243554] bg-[#0E1628] px-3 py-2 text-sm text-[#F1F5F9] font-mono"
                  placeholder="+977-98XXXXXXXX"
                />
              </div>
            )}

            {(mode === 'login' || mode === 'register') && (
              <div>
                <label className="block text-xs text-[#94A3B8] mb-1">Password</label>
                <input
                  type="password"
                  required
                  minLength={mode === 'register' ? 8 : 1}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-lg border border-[#243554] bg-[#0E1628] px-3 py-2 text-sm text-[#F1F5F9]"
                  placeholder={mode === 'register' ? 'Minimum 8 characters' : 'Enter password'}
                />
              </div>
            )}

            {mode === 'otp' && (
              <div>
                <label className="block text-xs text-[#94A3B8] mb-1">6-Digit Verification Code</label>
                <input
                  required
                  maxLength={6}
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
                  className="w-full rounded-lg border border-[#243554] bg-[#0E1628] px-3 py-2 text-sm text-[#F1F5F9] font-mono tracking-widest text-center"
                  placeholder="000000"
                />
              </div>
            )}

            {error && (
              <p className="text-xs text-[#F87171] bg-[#EF4444]/10 border border-[#EF4444]/25 rounded-lg px-3 py-2">
                {error}
              </p>
            )}
            {notice && (
              <p className="text-xs text-[#38BDF8] bg-[#38BDF8]/10 border border-[#38BDF8]/25 rounded-lg px-3 py-2">
                {notice}
              </p>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 px-4 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-60 text-sm font-medium text-white transition-colors"
            >
              {loading
                ? 'Please wait...'
                : mode === 'register'
                  ? 'Create Account'
                  : mode === 'otp'
                    ? 'Verify Code'
                    : mode === 'reset'
                      ? 'Send Reset Link'
                      : 'Sign In'}
            </button>

            <div className="flex items-center justify-between pt-2 text-xs text-[#94A3B8]">
              {mode === 'login' ? (
                <>
                  <button type="button" onClick={() => setMode('register')} className="hover:text-[#38BDF8]">
                    Create new account
                  </button>
                  <button type="button" onClick={() => setMode('reset')} className="hover:text-[#38BDF8]">
                    Forgot password?
                  </button>
                </>
              ) : (
                <button type="button" onClick={() => setMode('login')} className="hover:text-[#38BDF8]">
                  Back to sign in
                </button>
              )}
            </div>

            <div className="flex items-start gap-2 pt-3 border-t border-[#1E2D47] text-[11px] text-[#94A3B8]">
              <ShieldCheck className="w-4 h-4 text-[#10B981] shrink-0 mt-0.5" />
              <span>
                Never enter your MeroShare or TMS brokerage password. The first account registered in this session receives the Admin role for console verification.
              </span>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
