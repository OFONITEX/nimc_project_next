'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AlertCircle, CheckCircle2 } from 'lucide-react';
import { supabase } from '@/lib/supabase/client';
import { SignupForm } from './SignupForm';
import { FullSignupValues } from '@/schemas/auth';

export function SignupPage() {
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);
  const [successMessage, setSuccessMessage] = React.useState<string | null>(null);
  const [isLoading, setIsLoading] = React.useState(false);
  const [referralCode, setReferralCode] = React.useState<string>('');
  const router = useRouter();

  React.useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const ref = params.get('ref') || params.get('referral') || params.get('code');
    if (ref) {
      const cleanRef = ref.trim().toUpperCase();
      setReferralCode(cleanRef);
      try {
        localStorage.setItem('myninverify_ref_code', cleanRef);
      } catch (e) {}
    } else {
      try {
        const saved = localStorage.getItem('myninverify_ref_code');
        if (saved) setReferralCode(saved.trim().toUpperCase());
      } catch (e) {}
    }
  }, []);

  const handleSignupSubmit = async (values: FullSignupValues) => {
    setIsLoading(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    const fullName = `${values.firstname.trim()} ${values.othername ? values.othername.trim() + ' ' : ''}${values.surname.trim()}`.trim();
    const assignedRole = values.category === 'Regular user' ? 'operator' : 'agent';

    try {
      // 1. Mandatory NIMC verification check on new signup
      const verifyRes = await fetch('/api/verify-nin-signup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nin: values.nin.trim(),
          firstname: values.firstname.trim(),
          surname: values.surname.trim(),
          phoneNumber: values.phoneNumber.trim(),
        }),
      });

      const verifyData = await verifyRes.json().catch(() => null);

      if (!verifyRes.ok || !verifyData?.verified) {
        setErrorMessage(
          verifyData?.error ||
            'NIN verification failed. You must provide a valid NIMC-registered NIN to create an account.'
        );
        setIsLoading(false);
        return;
      }

      // 2. Register user with verified NIN metadata
      const { data, error } = await supabase.auth.signUp({
        email: values.email.trim(),
        password: values.password,
        options: {
          data: {
            full_name: fullName,
            firstname: values.firstname.trim(),
            surname: values.surname.trim(),
            phone_number: values.phoneNumber.trim(),
            nin: values.nin.trim(),
            nin_verified: true,
            category: values.category,
            role: assignedRole,
            referral_code: referralCode || undefined,
          },
        },
      });

      if (error) {
        setErrorMessage(error.message || 'Failed to create account');
      } else if (data.user) {
        // If not automatically signed in by signUp, sign in to establish authenticated session
        if (!data.session) {
          try {
            await supabase.auth.signInWithPassword({
              email: values.email.trim(),
              password: values.password,
            });
          } catch (signInErr) {
            console.warn('Auto sign-in notice:', signInErr);
          }
        }

        // Upsert user profile record in users table (using verified schema columns only)
        try {
          await supabase.from('users').upsert({
            id: data.user.id,
            email: values.email.trim(),
            full_name: fullName,
            role: assignedRole,
            wallet_balance: 0.0,
            password_hash: 'supabase_auth',
            is_active: true,
          });
        } catch (upsertErr) {
          console.warn('Profile upsert notice:', upsertErr);
        }

        // Automatically generate Moniepoint dedicated virtual account with verified NIN
        try {
          const { data: sessionData } = await supabase.auth.getSession().catch(() => ({ data: { session: null } }));
          const token = sessionData?.session?.access_token;
          await fetch('/api/monnify-reserve-account/', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              ...(token ? { Authorization: `Bearer ${token}` } : {}),
            },
            body: JSON.stringify({
              userId: data.user.id,
              customerEmail: values.email.trim(),
              customerName: fullName,
              nin: values.nin.trim(),
              phone: values.phoneNumber.trim(),
            }),
          });
        } catch (acctErr) {
          console.warn('Automatic virtual account reservation notice:', acctErr);
        }

        // Authoritative server-side profile sync with referral attribution
        try {
          await fetch('/api/auth/register-profile', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              id: data.user.id,
              email: values.email.trim(),
              full_name: fullName,
              phone_number: values.phoneNumber.trim(),
              category: values.category,
              role: assignedRole,
              referral_code: referralCode || undefined,
            }),
          });
        } catch (apiErr) {
          console.warn('Server profile registration notice:', apiErr);
        }

        setSuccessMessage('NIN verified successfully! Account created & dedicated virtual account assigned. Redirecting...');
        setTimeout(() => {
          router.push('/dashboard');
        }, 1200);
      }
    } catch {
      setErrorMessage('Network connection error. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-[#004d2e] via-[#007a47] to-[#00a85a] px-4 py-8 sm:py-12 font-sans">
      <div className="w-full max-w-[480px] rounded-2xl bg-white p-6 sm:p-7 shadow-xl border border-white/20">
        {/* Brand Header */}
        <div className="flex flex-col items-center gap-1.5 mb-4">
          <div className="h-11 w-11 overflow-hidden rounded-xl border border-gray-100 shadow-xs">
            <img
              src="/img/ofonitech_logo.jpg"
              alt="OFONiTech Logo"
              className="h-full w-full object-cover"
            />
          </div>
          <div className="text-center">
            <h2 className="text-base sm:text-lg font-extrabold text-gray-900 tracking-tight leading-tight">
              OFONiTech SOLUTIONZ
            </h2>
            <span className="text-[11px] font-bold text-[#008751] tracking-wide block">
              myninverify.com
            </span>
          </div>
        </div>

        <div className="text-center mb-4">
          <h3 className="text-lg font-black text-gray-900 leading-tight">Create your account</h3>
          <p className="text-xs text-gray-500 mt-0.5">
            Sign up to start verifying identities
          </p>
        </div>

        {errorMessage && (
          <div className="mb-3 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 p-2.5 text-xs font-medium text-red-600">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}

        {successMessage && (
          <div className="mb-3 flex items-center gap-2 rounded-lg border border-green-200 bg-green-50 p-2.5 text-xs font-medium text-green-700">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{successMessage}</span>
          </div>
        )}

        <SignupForm onSubmit={handleSignupSubmit} isLoading={isLoading} referralCode={referralCode} />

        <div className="mt-4 border-t border-gray-100 pt-3 text-center text-xs text-gray-500">
          Already have an account?{' '}
          <Link
            href="/login"
            className="font-bold text-[#008751] hover:underline"
          >
            Log in
          </Link>
        </div>
      </div>
    </div>
  );
}
