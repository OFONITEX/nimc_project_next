'use client';

import * as React from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { Eye, EyeOff, Tag, Phone, CreditCard, ChevronDown, CheckCircle2, AlertCircle } from 'lucide-react';
import { FullSignupValues, fullSignupSchema } from '@/schemas/auth';

export interface SignupFormProps {
  onSubmit: (values: FullSignupValues) => Promise<void>;
  isLoading: boolean;
  referralCode?: string;
}

export function SignupForm({ onSubmit, isLoading, referralCode }: SignupFormProps) {
  const [showPassword, setShowPassword] = React.useState(false);
  const [ninVerification, setNinVerification] = React.useState<{
    status: 'idle' | 'verifying' | 'verified' | 'failed';
    citizenName?: string;
    message?: string;
  }>({ status: 'idle' });

  const {
    register,
    handleSubmit,
    watch,
    formState: { errors },
  } = useForm<FullSignupValues>({
    resolver: zodResolver(fullSignupSchema),
    defaultValues: {
      surname: '',
      firstname: '',
      othername: '',
      phoneNumber: '',
      nin: '',
      category: '' as any,
      email: '',
      password: '',
      password_confirmation: '',
    },
  });

  const ninValue = watch('nin') || '';

  const handleVerifyNinClick = async () => {
    const clean = String(ninValue).replace(/\D/g, '').trim();
    if (clean.length !== 11) return;

    setNinVerification({ status: 'verifying' });
    try {
      const res = await fetch('/api/verify-nin-signup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nin: clean }),
      });
      const data = await res.json();
      if (res.ok && data.verified) {
        setNinVerification({
          status: 'verified',
          citizenName: data.citizenName,
          message: 'NIN verified with NIMC database',
        });
      } else {
        setNinVerification({
          status: 'failed',
          message: data.error || 'NIN verification failed. Please check the 11 digits.',
        });
      }
    } catch {
      setNinVerification({
        status: 'failed',
        message: 'Could not connect to verification gateway.',
      });
    }
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
      {referralCode && (
        <div className="flex items-center gap-2 p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold">
          <Tag className="h-4 w-4 text-[#008751] shrink-0" />
          <span>Referred by Partner: <strong className="font-mono text-[#008751]">{referralCode}</strong></span>
        </div>
      )}

      {/* Surname & First Name Side-by-Side */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label
            htmlFor="surname"
            className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1.5"
          >
            Surname <span className="text-red-500">*</span>
          </label>
          <input
            id="surname"
            type="text"
            placeholder="e.g. Okafor"
            disabled={isLoading}
            {...register('surname')}
            className="w-full rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 text-base sm:text-sm text-gray-900 placeholder:text-gray-400 outline-none transition-all focus:border-[#008751] focus:bg-white focus:ring-2 focus:ring-[#008751]/20 disabled:opacity-60"
          />
          {errors.surname && (
            <p className="mt-1 text-xs font-semibold text-red-500">{errors.surname.message}</p>
          )}
        </div>

        <div>
          <label
            htmlFor="firstname"
            className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1.5"
          >
            First Name <span className="text-red-500">*</span>
          </label>
          <input
            id="firstname"
            type="text"
            placeholder="e.g. Emeka"
            disabled={isLoading}
            {...register('firstname')}
            className="w-full rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 text-base sm:text-sm text-gray-900 placeholder:text-gray-400 outline-none transition-all focus:border-[#008751] focus:bg-white focus:ring-2 focus:ring-[#008751]/20 disabled:opacity-60"
          />
          {errors.firstname && (
            <p className="mt-1 text-xs font-semibold text-red-500">{errors.firstname.message}</p>
          )}
        </div>
      </div>

      {/* Other Name */}
      <div>
        <label
          htmlFor="othername"
          className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1.5"
        >
          Other Name <span className="text-gray-400 font-normal normal-case">(optional)</span>
        </label>
        <input
          id="othername"
          type="text"
          placeholder="Middle name"
          disabled={isLoading}
          {...register('othername')}
          className="w-full rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 text-base sm:text-sm text-gray-900 placeholder:text-gray-400 outline-none transition-all focus:border-[#008751] focus:bg-white focus:ring-2 focus:ring-[#008751]/20 disabled:opacity-60"
        />
      </div>

      {/* Phone Number (Compulsory) */}
      <div>
        <label
          htmlFor="phoneNumber"
          className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1.5"
        >
          Phone Number <span className="text-red-500">*</span>
        </label>
        <div className="relative">
          <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-gray-400">
            <Phone className="h-4 w-4" />
          </div>
          <input
            id="phoneNumber"
            type="tel"
            maxLength={11}
            placeholder="08012345678"
            autoComplete="tel"
            disabled={isLoading}
            {...register('phoneNumber')}
            className="w-full rounded-xl border border-gray-200 bg-gray-50 pl-10 pr-4 py-3 text-base sm:text-sm text-gray-900 placeholder:text-gray-400 outline-none transition-all focus:border-[#008751] focus:bg-white focus:ring-2 focus:ring-[#008751]/20 disabled:opacity-60 font-medium"
          />
        </div>
        {errors.phoneNumber && (
          <p className="mt-1 text-xs font-semibold text-red-500">{errors.phoneNumber.message}</p>
        )}
      </div>

      {/* NIN Input (Compulsory - verified with NIMC for virtual account) */}
      <div>
        <div className="flex items-center justify-between mb-1.5">
          <label
            htmlFor="nin"
            className="block text-xs font-bold text-gray-700 uppercase tracking-wider"
          >
            NIN <span className="text-red-500">*</span>
          </label>
          {ninVerification.status === 'verified' && (
            <span className="text-[11px] font-bold text-emerald-600 flex items-center gap-1">
              <CheckCircle2 className="h-3 w-3" /> NIMC Verified
            </span>
          )}
        </div>
        <div className="relative">
          <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-gray-400">
            <CreditCard className="h-4 w-4" />
          </div>
          <input
            id="nin"
            type="text"
            maxLength={11}
            placeholder="Enter 11-digit NIN"
            disabled={isLoading || ninVerification.status === 'verifying'}
            {...register('nin', {
              onChange: () => {
                if (ninVerification.status !== 'idle') {
                  setNinVerification({ status: 'idle' });
                }
              },
            })}
            className={`w-full rounded-xl border bg-gray-50 pl-10 pr-24 py-3 text-base sm:text-sm text-gray-900 placeholder:text-gray-400 outline-none transition-all focus:bg-white focus:ring-2 disabled:opacity-60 font-mono tracking-wider ${
              ninVerification.status === 'verified'
                ? 'border-emerald-500 focus:border-emerald-500 focus:ring-emerald-500/20'
                : ninVerification.status === 'failed'
                ? 'border-red-500 focus:border-red-500 focus:ring-red-500/20'
                : 'border-gray-200 focus:border-[#008751] focus:ring-[#008751]/20'
            }`}
          />
          <div className="absolute inset-y-0 right-1.5 flex items-center">
            {ninVerification.status === 'verified' ? (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-100 text-emerald-800 text-xs font-bold">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" /> Verified
              </span>
            ) : (
              <button
                type="button"
                onClick={handleVerifyNinClick}
                disabled={
                  isLoading ||
                  String(ninValue).replace(/\D/g, '').length !== 11 ||
                  ninVerification.status === 'verifying'
                }
                className="px-3 py-1.5 rounded-lg bg-[#008751] hover:bg-[#007043] disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-bold transition-all shadow-xs active:scale-95 cursor-pointer whitespace-nowrap"
              >
                {ninVerification.status === 'verifying' ? 'Verifying...' : 'Verify NIN'}
              </button>
            )}
          </div>
        </div>

        {ninVerification.status === 'verified' ? (
          <p className="text-xs text-emerald-600 font-bold flex items-center gap-1 mt-1.5">
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
            <span>NIMC Verified Citizen: {ninVerification.citizenName || 'Record Active'}</span>
          </p>
        ) : ninVerification.status === 'failed' ? (
          <p className="text-xs text-red-600 font-semibold flex items-center gap-1 mt-1.5">
            <AlertCircle className="h-3.5 w-3.5 shrink-0" />
            <span>{ninVerification.message}</span>
          </p>
        ) : (
          <p className="text-[11px] text-gray-500 mt-1">
            Your NIN is verified with NIMC and used to create your virtual account.
          </p>
        )}

        {errors.nin && (
          <p className="mt-1 text-xs font-semibold text-red-500">{errors.nin.message}</p>
        )}
      </div>

      {/* Category (sign up as) */}
      <div>
        <label
          htmlFor="category"
          className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1.5"
        >
          Category (sign up as) <span className="text-red-500">*</span>
        </label>
        <div className="relative">
          <select
            id="category"
            disabled={isLoading}
            defaultValue=""
            {...register('category')}
            className="w-full appearance-none rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 pr-10 text-base sm:text-sm text-gray-900 outline-none transition-all focus:border-[#008751] focus:bg-white focus:ring-2 focus:ring-[#008751]/20 disabled:opacity-60 cursor-pointer font-medium"
          >
            <option value="">Select</option>
            <option value="Regular user">Regular user</option>
            <option value="SIM agent">SIM agent</option>
            <option value="NIN Agent">NIN Agent</option>
            <option value="Computer Operator">Computer Operator</option>
            <option value="Bank staff">Bank staff</option>
            <option value="immigration officer">immigration officer</option>
          </select>
          <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center pr-3 text-gray-400">
            <ChevronDown className="h-4 w-4" />
          </div>
        </div>
        {errors.category && (
          <p className="mt-1 text-xs font-semibold text-red-500">{errors.category.message}</p>
        )}
      </div>

      {/* Email */}
      <div>
        <label
          htmlFor="suEmail"
          className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1.5"
        >
          Email Address <span className="text-red-500">*</span>
        </label>
        <input
          id="suEmail"
          type="email"
          placeholder="you@example.com"
          autoComplete="email"
          disabled={isLoading}
          {...register('email')}
          className="w-full rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 text-base sm:text-sm text-gray-900 placeholder:text-gray-400 outline-none transition-all focus:border-[#008751] focus:bg-white focus:ring-2 focus:ring-[#008751]/20 disabled:opacity-60"
        />
        {errors.email && (
          <p className="mt-1 text-xs font-semibold text-red-500">{errors.email.message}</p>
        )}
      </div>

      {/* Password & Confirm Password Side-by-Side */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label
            htmlFor="suPassword"
            className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1.5"
          >
            Password <span className="text-red-500">*</span>
          </label>
          <div className="relative">
            <input
              id="suPassword"
              type={showPassword ? 'text' : 'password'}
              placeholder="Min. 6 chars"
              autoComplete="new-password"
              disabled={isLoading}
              {...register('password')}
              className="w-full rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 pr-10 text-base sm:text-sm text-gray-900 placeholder:text-gray-400 outline-none transition-all focus:border-[#008751] focus:bg-white focus:ring-2 focus:ring-[#008751]/20 disabled:opacity-60"
            />
            <button
              type="button"
              onClick={() => setShowPassword((p) => !p)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 transition-colors p-1"
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
          {errors.password && (
            <p className="mt-1 text-xs font-semibold text-red-500">{errors.password.message}</p>
          )}
        </div>

        <div>
          <label
            htmlFor="suConfirm"
            className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1.5"
          >
            Confirm Password <span className="text-red-500">*</span>
          </label>
          <input
            id="suConfirm"
            type={showPassword ? 'text' : 'password'}
            placeholder="Repeat password"
            autoComplete="new-password"
            disabled={isLoading}
            {...register('password_confirmation')}
            className="w-full rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 text-base sm:text-sm text-gray-900 placeholder:text-gray-400 outline-none transition-all focus:border-[#008751] focus:bg-white focus:ring-2 focus:ring-[#008751]/20 disabled:opacity-60"
          />
          {errors.password_confirmation && (
            <p className="mt-1 text-xs font-semibold text-red-500">
              {errors.password_confirmation.message}
            </p>
          )}
        </div>
      </div>

      <button
        type="submit"
        disabled={isLoading}
        className="w-full mt-2 rounded-xl bg-[#008751] py-3.5 text-sm font-bold text-white uppercase tracking-wider shadow-sm transition-all hover:bg-[#006b40] active:scale-[0.99] disabled:opacity-60 flex items-center justify-center gap-2"
      >
        {isLoading ? (
          <>
            <div className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
            Creating Account...
          </>
        ) : (
          'Sign Up'
        )}
      </button>
    </form>
  );
}
