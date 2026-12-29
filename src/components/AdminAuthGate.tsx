import { useState } from 'react';
import { ArrowLeft, Eye, EyeOff, KeyRound, Lock, ShieldCheck } from 'lucide-react';
import type { AdminStatus } from '../types.ts';
import { loginAdmin, setupAdminCode } from '../utils/api.ts';

interface AdminAuthGateProps {
  status: AdminStatus;
  onAuthenticated: (token: string) => void;
  onBackToStore: () => void;
}

export function AdminAuthGate({
  status,
  onAuthenticated,
  onBackToStore,
}: AdminAuthGateProps) {
  const [code, setCode] = useState('');
  const [confirmCode, setConfirmCode] = useState('');
  const [showCode, setShowCode] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isSetupMode = status.setupRequired;

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);

    const trimmed = code.trim();
    if (trimmed.length < 4) {
      setError('Access code must be at least 4 characters.');
      return;
    }

    if (isSetupMode && trimmed !== confirmCode.trim()) {
      setError('Access codes do not match.');
      return;
    }

    setSubmitting(true);
    try {
      const response = isSetupMode
        ? await setupAdminCode(trimmed)
        : await loginAdmin(trimmed);
      onAuthenticated(response.token);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="relative z-10 mx-auto flex min-h-[calc(100vh-4rem)] w-full max-w-lg flex-col items-center justify-center px-5 py-16">
      <div className="glass-panel modal-enter w-full rounded-2xl p-8 sm:p-10">
        <div className="mb-6 flex h-12 w-12 items-center justify-center rounded-xl border border-cyan-400/35 bg-cyan-400/12 text-cyan-300 shadow-[0_0_28px_-6px_rgba(34,211,238,0.55)]">
          {isSetupMode ? <ShieldCheck className="h-6 w-6" /> : <Lock className="h-6 w-6" />}
        </div>

        <h1 className="font-display mb-2 text-2xl font-bold tracking-tight text-white">
          {isSetupMode ? 'Admin Access Setup' : 'Admin Login'}
        </h1>

        <p className="mb-7 text-sm leading-relaxed text-slate-400">
          {isSetupMode
            ? 'Activate your Admin Panel by setting your access code once. It will be hashed on the server and used for all future Admin Login sessions.'
            : 'Enter your admin access code to add, edit, delete products, and upload app photos.'}
        </p>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="admin-access-code"
              className="mb-1.5 block text-xs font-medium text-slate-300"
            >
              {isSetupMode ? 'Create Access Code' : 'Access Code'}
            </label>
            <div className="relative">
              <KeyRound className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-500" />
              <input
                id="admin-access-code"
                type={showCode ? 'text' : 'password'}
                value={code}
                onChange={(event) => setCode(event.target.value)}
                autoComplete={isSetupMode ? 'new-password' : 'current-password'}
                placeholder={isSetupMode ? 'Enter new access code' : 'Enter access code'}
                required
                className="glass-input h-12 w-full rounded-xl pl-10 pr-11 text-sm placeholder:text-slate-500"
              />
              <button
                type="button"
                aria-label={showCode ? 'Hide access code' : 'Show access code'}
                onClick={() => setShowCode((prev) => !prev)}
                className="absolute top-1/2 right-2.5 inline-flex h-8 w-8 -translate-y-1/2 cursor-pointer items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-white/[0.08] hover:text-slate-200"
              >
                {showCode ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          {isSetupMode && (
            <div>
              <label
                htmlFor="admin-confirm-code"
                className="mb-1.5 block text-xs font-medium text-slate-300"
              >
                Confirm Access Code
              </label>
              <input
                id="admin-confirm-code"
                type={showCode ? 'text' : 'password'}
                value={confirmCode}
                onChange={(event) => setConfirmCode(event.target.value)}
                autoComplete="new-password"
                placeholder="Re-enter access code"
                required
                className="glass-input h-12 w-full rounded-xl px-4 text-sm placeholder:text-slate-500"
              />
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200"
            >
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="mt-2 flex min-h-12 w-full cursor-pointer items-center justify-center rounded-xl bg-white px-5 py-3 text-sm font-semibold text-slate-950 transition-all hover:bg-sky-200 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting
              ? isSetupMode
                ? 'Securing Dashboard...'
                : 'Verifying...'
              : isSetupMode
                ? 'Save Access Code & Unlock'
                : 'Unlock Admin Dashboard'}
          </button>
        </form>

        {isSetupMode && (
          <p className="mt-5 text-xs leading-relaxed text-slate-500">
            This setup form locks automatically after the first code is saved. For production
            deployments, you can also set <span className="font-mono text-slate-400">ADMIN_ACCESS_CODE</span> in
            server secrets.
          </p>
        )}

        <div className="mt-6 border-t border-white/[0.08] pt-5">
          <button
            type="button"
            onClick={onBackToStore}
            className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-400 transition-colors hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Storefront</span>
          </button>
        </div>
      </div>
    </div>
  );
}
