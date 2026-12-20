'use client';
// [GUARDRAIL: verification_slips_pdf] — Locked by guardrails.manifest.json. Run `npm run guardrails:open -- verification_slips_pdf` before editing.

import * as React from 'react';
import { IdCard, Hash, Phone, User, AlertCircle, Clock, ShieldAlert, Sparkles, X } from 'lucide-react';
import { useVerifyIdentityMutation, VerifyPayload } from '@/redux/api/verificationApi';
import { NinVerificationData } from '@/models/verification/Verification';
import { parseApiError } from '@/helpers/api/errorParser';
import { Card } from '@/components/ui/atoms/Card';
import { Button } from '@/components/ui/atoms/Button';
import { Badge } from '@/components/ui/atoms/Badge';
import { ContentWidthContainer } from '@/components/ui/molecules/ContentWidthContainer';
import { useAppDispatch, useAppSelector } from '@/redux/hooks';
import { updateDedicatedAccount } from '@/redux/slices/authSlice';
import { formatMoney } from '@/helpers/format/formatMoney';
import { supabase } from '@/lib/supabase/client';
import { VerifyNinForm } from './VerifyNinForm';
import { VerifyResultCard } from './VerifyResultCard';

export function VerifyNinPage() {
  const [activeTab, setActiveTab] = React.useState<'nin' | 'phone' | 'demo' | null>(null);
  const [resultData, setResultData] = React.useState<NinVerificationData | null>(null);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);
  const [historyRows, setHistoryRows] = React.useState<any[]>([]);
  const [loadingHistory, setLoadingHistory] = React.useState(false);

  const dispatch = useAppDispatch();
  const currentUser = useAppSelector((state) => state.auth.currentUser);
  const [verifyIdentity, { isLoading, isError, error, reset }] = useVerifyIdentityMutation();

  const normalizedEmail = (currentUser?.email || '').toLowerCase().trim();
  const isAdmin = normalizedEmail === 'brinoekanem@gmail.com' || currentUser?.role === 'admin';
  const isAgent = !isAdmin && currentUser?.role === 'agent';
  const feeText = isAdmin ? '₦100' : (isAgent ? '₦150' : '₦200');

  // Load 24h History
  const loadHistory = React.useCallback(async () => {
    if (!currentUser?.id && !currentUser?.email) return;
    setLoadingHistory(true);
    try {
      const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
      let query = supabase
        .from('verification_history')
        .select('*')
        .gte('created_at', since)
        .order('created_at', { ascending: false })
        .limit(25);

      if (!isAdmin) {
        if (currentUser?.id && currentUser?.email) {
          query = query.or(`user_id.eq.${currentUser.id},user_email.eq.${currentUser.email}`);
        } else if (currentUser?.id) {
          query = query.eq('user_id', currentUser.id);
        } else if (currentUser?.email) {
          query = query.eq('user_email', currentUser.email);
        }
      }

      const { data } = await query;
      let rows = data || [];
      if (!isAdmin) {
        rows = rows.filter((r: any) =>
          (currentUser?.id && r.user_id === currentUser.id) ||
          (currentUser?.email && (r.user_email || '').toLowerCase().trim() === (currentUser.email || '').toLowerCase().trim())
        );
      }
      setHistoryRows(rows);
    } catch (err) {
      console.warn('History load error:', err);
    } finally {
      setLoadingHistory(false);
    }
  }, [currentUser?.id, currentUser?.email, isAdmin]);

  React.useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  React.useEffect(() => {
    if (isError && error) {
      setErrorMessage(parseApiError(error, 'Verification lookup failed'));
    }
  }, [isError, error]);

  const handleVerifySubmit = async (payload: VerifyPayload) => {
    setErrorMessage(null);
    setResultData(null);
    reset();

    try {
      const response = await verifyIdentity(payload).unwrap();
      if (response.success && response.data) {
        const respPdf =
          (response.data as any)?.pdf_url ||
          (response as any)?.pdf_url ||
          (response.data as any)?.download_url ||
          (response as any)?.download_url;
        const respDl =
          (response.data as any)?.download_url ||
          (response as any)?.download_url ||
          (response.data as any)?.pdf_url ||
          (response as any)?.pdf_url;
        setResultData({
          ...response.data,
          pdf_url: respPdf,
          download_url: respDl,
        } as NinVerificationData);

        // If a new Monnify dedicated account was auto-generated, sync with Redux
        const va = (response as any)?.virtual_account;
        if (va?.accountNumber) {
          dispatch(
            updateDedicatedAccount({
              accountNumber: va.accountNumber,
              bankName: va.bankName,
              accountReference: va.accountReference,
              kycStatus: va.kycStatus || 'verified',
            })
          );
        }

        loadHistory();
      } else {
        setErrorMessage(response.error || 'Verification query was not successful');
      }
    } catch (err) {
      setErrorMessage(parseApiError(err, 'Failed to perform verification lookup'));
    }
  };

  const handleReset = () => {
    setResultData(null);
    setErrorMessage(null);
    reset();
  };

  const subServices = [
    {
      id: 'nin' as const,
      icon: <Hash className="h-5 w-5 text-[#3c4fe0]" />,
      bg: 'bg-[#e8f0fe]',
      title: 'Verify by NIN Number',
      desc: 'Submit an 11-digit NIN',
      price: feeText,
    },
    {
      id: 'phone' as const,
      icon: <Phone className="h-5 w-5 text-[#00897b]" />,
      bg: 'bg-[#e0f7f4]',
      title: 'Verify by Phone Number',
      desc: 'Lookup NIN linked to a phone',
      price: feeText,
    },
    {
      id: 'demo' as const,
      icon: <User className="h-5 w-5 text-[#8e24aa]" />,
      bg: 'bg-[#f3e5f5]',
      title: 'Verify by Demography',
      desc: 'Firstname, Lastname, DOB, Gender',
      price: feeText,
    },
  ];

  return (
    <ContentWidthContainer variant="wide" className="space-y-6">
      {/* ── Page Header ── */}
      <div className="flex items-center gap-3 sm:gap-4">
        <div className="flex h-11 w-11 sm:h-13 sm:w-13 items-center justify-center rounded-xl sm:rounded-2xl bg-gradient-to-br from-[#1a7a4a] to-[#0d4f2f] text-white shadow-sm shrink-0">
          <IdCard className="h-6 w-6 sm:h-7 sm:w-7" />
        </div>
        <div>
          <h2 className="text-xl sm:text-2xl font-black tracking-tight text-foreground">
            NIN Verification
          </h2>
          <p className="text-xs sm:text-sm text-muted-foreground">
            Verify a National Identification Number through multiple channels
          </p>
        </div>
      </div>

      {/* ── Sub-service Cards & Verification Box (2-Column Grid) ── */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 sm:gap-4 items-start">
        {subServices.map((s) => {
          const isSelected = activeTab === s.id;
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => {
                setActiveTab(activeTab === s.id ? null : s.id);
                setErrorMessage(null);
                setResultData(null);
              }}
              className={`text-left rounded-xl sm:rounded-2xl bg-card p-4 sm:p-5 border-2 transition-all duration-200 cursor-pointer shadow-xs hover:-translate-y-0.5 hover:shadow-md flex items-center justify-between gap-3 ${isSelected
                  ? 'border-[#008751] ring-2 ring-[#008751]/20 bg-[#008751]/5'
                  : 'border-border hover:border-gray-300'
                }`}
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${s.bg} shadow-2xs`}>
                  {s.icon}
                </div>
                <div className="min-w-0">
                  <div className="font-bold text-foreground text-sm sm:text-base mb-0.5 truncate">
                    {s.title}
                  </div>
                  <div className="text-xs text-muted-foreground line-clamp-1">
                    {s.desc}
                  </div>
                </div>
              </div>
              <div className="font-extrabold text-[#008751] text-xs sm:text-sm shrink-0 px-2.5 py-1 rounded-lg bg-[#008751]/10 border border-[#008751]/20">
                {s.price}
              </div>
            </button>
          );
        })}

        {/* ── Active Verification Box (Slot 4 - Next to 'Verify by Demography') ── */}
        {activeTab && (
          <div className={resultData ? "w-full md:col-span-2" : "w-full"}>
            {resultData ? (
              <VerifyResultCard data={resultData} onReset={handleReset} />
            ) : (
              <Card className="p-5 sm:p-6 border border-border shadow-xs rounded-2xl">
                <div className="mb-4 pb-3 border-b border-border flex items-center justify-between">
                  <h3 className="text-base font-bold text-foreground flex items-center gap-2">
                    <span className="flex h-2.5 w-2.5 rounded-full bg-[#008751]" />
                    {activeTab === 'nin' && 'Verify with 11-Digit NIN Number'}
                    {activeTab === 'phone' && 'Verify with Registered Phone Number'}
                    {activeTab === 'demo' && 'Verify with Citizen Demographics'}
                  </h3>
                  <div className="flex items-center gap-2">
                    <Badge variant="secondary" className="font-bold text-xs text-[#008751]">
                      Fee: {feeText}
                    </Badge>
                    <button
                      type="button"
                      onClick={() => setActiveTab(null)}
                      className="text-muted-foreground hover:text-foreground p-1 rounded-md hover:bg-muted transition-colors cursor-pointer"
                      title="Close verification box"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                {errorMessage && (
                  <div className="mb-4 flex items-center gap-2.5 rounded-xl border border-red-200 bg-red-50 p-3 text-xs sm:text-sm font-semibold text-red-600">
                    <AlertCircle className="h-4 w-4 shrink-0" />
                    <span>{errorMessage}</span>
                  </div>
                )}

                <VerifyNinForm
                  activeTab={activeTab}
                  onSubmit={handleVerifySubmit}
                  isLoading={isLoading}
                />
              </Card>
            )}
          </div>
        )}
      </div>

      {/* ── Note Alert Banner (Moved Down) ── */}
      <div className="flex items-start gap-3 rounded-xl bg-[#fffbe6] border border-[#ffe58f] p-3.5 sm:p-4 text-xs sm:text-sm text-[#7a5f00] leading-relaxed">
        <Sparkles className="h-5 w-5 text-[#f59e0b] shrink-0 mt-0.5" />
        <div>
          <strong>Note:</strong> We don&apos;t charge for &apos;no record found&apos; results — your wallet is only debited on a successful match.
        </div>
      </div>

      {/* ── 24-Hour Verification History Widget ── */}
      <div className="rounded-2xl border border-border bg-card shadow-xs overflow-hidden mt-8">
        <div className="p-4 sm:p-5 border-b border-border flex items-center justify-between flex-wrap gap-2">
          <div>
            <h3 className="text-base font-bold text-foreground flex items-center gap-2">
              <Clock className="h-4 w-4 text-[#008751]" /> 24-Hour Verification History
            </h3>
            <p className="text-xs text-muted-foreground mt-0.5">
              Verifications from the past 24 hours (Free re-downloads available)
            </p>
          </div>
          <Badge variant="outline" className="text-[11px] gap-1 py-1 font-bold text-emerald-700 bg-emerald-50 border-emerald-200">
            <ShieldAlert className="h-3.5 w-3.5" /> 24h Free Re-Download
          </Badge>
        </div>

        <div className="overflow-x-auto -webkit-overflow-scrolling-touch">
          {loadingHistory ? (
            <div className="p-8 text-center text-xs text-muted-foreground">Loading recent verifications...</div>
          ) : historyRows.length === 0 ? (
            <div className="p-8 text-center text-xs text-muted-foreground italic">
              No verifications processed in the last 24 hours.
            </div>
          ) : (
            <table className="w-full min-w-[580px] text-left text-xs">
              <thead className="bg-muted/50 text-muted-foreground font-bold border-b border-border uppercase tracking-wider text-[10px]">
                <tr>
                  <th className="px-4 py-3">Timestamp</th>
                  <th className="px-4 py-3">Service</th>
                  <th className="px-4 py-3">Query</th>
                  <th className="px-4 py-3">Citizen Name</th>
                  <th className="px-4 py-3">Fee</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {historyRows.map((row) => (
                  <tr key={row.id} className="hover:bg-muted/30 transition-colors">
                    <td className="px-4 py-3 whitespace-nowrap text-muted-foreground">
                      {new Date(row.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </td>
                    <td className="px-4 py-3 font-semibold uppercase text-foreground">
                      {row.service_type || 'NIN'}
                    </td>
                    <td className="px-4 py-3 font-mono font-bold text-foreground">
                      {row.query_value || '—'}
                    </td>
                    <td className="px-4 py-3 font-medium text-foreground">
                      {[row.first_name, row.last_name].filter(Boolean).join(' ') || '—'}
                    </td>
                    <td className="px-4 py-3 font-bold text-[#008751]">
                      {formatMoney(row.amount_charged || 0)}
                    </td>
                    <td className="px-4 py-3">
                      <span className="inline-flex items-center rounded-md bg-green-50 px-2 py-0.5 text-[10px] font-bold text-green-700 border border-green-200">
                        SUCCESS
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      {row.download_url ? (
                        <a
                          href={row.download_url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-[11px] font-bold text-[#008751] hover:underline"
                        >
                          Slip PDF
                        </a>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setResultData({
                              nin: row.query_value,
                              firstname: row.first_name,
                              lastname: row.last_name,
                              gender: row.gender,
                              dob: row.date_of_birth,
                              tracking_id: row.reference,
                              phone: row.query_value && row.query_value.startsWith('0') ? row.query_value : '',
                              pdf_url: row.download_url,
                              download_url: row.download_url,
                            } as any);
                            window.scrollTo({ top: 0, behavior: 'smooth' });
                          }}
                          className="inline-flex items-center gap-1 text-[11px] font-bold text-blue-600 hover:underline cursor-pointer"
                        >
                          Generate Slip
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </ContentWidthContainer>
  );
}

