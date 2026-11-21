'use client';

import * as React from 'react';
import { ShieldCheck, X, AlertCircle, CheckCircle2, Lock, Landmark, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/atoms/Button';
import { Input } from '@/components/ui/atoms/Input';

interface NinKycModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (data: { accountNumber: string; bankName: string; accountName: string }) => void;
}

export function NinKycModal({ isOpen, onClose, onSuccess }: NinKycModalProps) {
  const [nin, setNin] = React.useState('');
  const [consent, setConsent] = React.useState(false);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  if (!isOpen) return null;

  const handleNinChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value.replace(/\D/g, '').slice(0, 11);
    setNin(val);
    if (error) setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (nin.length !== 11) {
      setError('Please enter a valid 11-digit National Identity Number (NIN).');
      return;
    }
    if (!consent) {
      setError('You must accept the identity verification consent to proceed.');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const res = await fetch('/api/monnify-reserve-account', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nin }),
      });

      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || 'Failed to activate dedicated virtual account.');
      }

      onSuccess(json.data);
      onClose();
    } catch (err: any) {
      setError(err.message || 'Verification failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-150">
      <div
        className="w-full max-w-md bg-white rounded-2xl shadow-2xl border border-gray-100 overflow-hidden relative"
        role="dialog"
        aria-modal="true"
      >
        {/* Modal Header */}
        <div className="bg-gradient-to-r from-emerald-800 to-[#008751] p-5 text-white relative">
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            className="absolute top-4 right-4 p-1 rounded-full text-white/80 hover:text-white hover:bg-white/10 transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-white/15 flex items-center justify-center border border-white/20 shrink-0">
              <Landmark className="h-5 w-5 text-white" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white flex items-center gap-1.5">
                <span>Activate Dedicated Account</span>
                <Sparkles className="h-4 w-4 text-emerald-200" />
              </h3>
              <p className="text-xs text-white/80">Permanent 24/7 bank transfer account</p>
            </div>
          </div>
        </div>

        {/* Modal Body */}
        <form onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-4">
          <div>
            <label className="block text-xs font-bold text-gray-700 mb-1">
              11-Digit National Identity Number (NIN) <span className="text-red-500">*</span>
            </label>
            <div className="relative">
              <Input
                type="text"
                inputMode="numeric"
                placeholder="e.g. 20251304008"
                value={nin}
                onChange={handleNinChange}
                disabled={loading}
                className="font-mono text-base tracking-wider pr-14"
                maxLength={11}
                required
              />
              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-gray-400">
                {nin.length}/11
              </span>
            </div>
            <p className="text-[11px] text-gray-500 mt-1">
              Used strictly to reserve your dedicated account with Central Bank of Nigeria (CBN) compliance.
            </p>
          </div>

          {/* Privacy & Regulatory Box */}
          <div className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-100 text-[11px] text-emerald-900 space-y-1.5">
            <div className="flex items-center gap-1.5 font-bold text-emerald-950">
              <ShieldCheck className="h-4 w-4 text-emerald-700 shrink-0" />
              <span>NDPA 2023 &amp; CBN Regulatory Protection</span>
            </div>
            <p className="leading-relaxed text-emerald-900/90">
              In compliance with CBN Virtual Account regulations and the Nigeria Data Protection Act 2023, your NIN is transmitted securely and is <strong>never permanently stored</strong> on our servers.
            </p>
          </div>

          {/* Consent Checkbox */}
          <label className="flex items-start gap-2.5 cursor-pointer text-xs text-gray-700 select-none">
            <input
              type="checkbox"
              checked={consent}
              onChange={(e) => setConsent(e.target.checked)}
              disabled={loading}
              className="mt-0.5 h-4 w-4 rounded border-gray-300 text-emerald-600 focus:ring-emerald-500"
            />
            <span>
              I authorize OFONITECH SOLUTIONZ to verify my NIN for dedicated virtual bank account reservation.
            </span>
          </label>

          {error && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 flex items-start gap-2">
              <AlertCircle className="h-4 w-4 shrink-0 text-red-600 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* Action Buttons */}
          <div className="pt-2 flex items-center gap-3">
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              disabled={loading}
              className="w-1/3"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={loading || nin.length !== 11 || !consent}
              className="w-2/3 bg-[#008751] hover:bg-[#007043] text-white font-bold"
            >
              {loading ? 'Activating...' : 'Generate Account'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
