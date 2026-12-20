'use client';

import * as React from 'react';
import { Provider } from 'react-redux';
import { store } from '@/redux/store';
import { setAuthUser, setAuthLoading, updateWalletBalance, clearAuth } from '@/redux/slices/authSlice';
import { supabase } from '@/lib/supabase/client';
import { UserProfile, UserRole } from '@/models/user/User';

import { InactivityTracker, INACTIVITY_TIMEOUT_MS, LAST_ACTIVITY_KEY, INACTIVITY_FLAG_KEY } from '@/components/layout/InactivityTracker';

if (typeof window !== 'undefined' && process.env.NODE_ENV !== 'production') {
  (window as any).__store = store;
}

function AuthStateSync({ children }: { children: React.ReactNode }) {
  React.useEffect(() => {
    const getStoredVerified = (currentUserId?: string, currentEmail?: string) => {
      if (typeof window === 'undefined' || !currentUserId) return null;
      try {
        // Purge legacy unscoped keys so photos/accounts never leak across users
        localStorage.removeItem('nin_verified_photo');
        localStorage.removeItem('nin_verified_data');
        const raw = localStorage.getItem(`nin_verified_data_${currentUserId}`);
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        if (!currentUserId && !currentEmail) return null;
        if (currentUserId && (!parsed.userId || parsed.userId !== currentUserId)) return null;
        if (currentEmail && (!parsed.email || parsed.email.toLowerCase() !== currentEmail.toLowerCase())) return null;
        if (parsed.nin && parsed.accountNumber && parsed.accountNumber === String(parsed.nin).slice(-10)) return null;
        return parsed;
      } catch {
        return null;
      }
    };

    async function fetchAndSetUser(userId: string, email: string, sessionUser?: any) {
      try {
        let meta = sessionUser?.user_metadata || {};

        // 1. Fetch fresh user metadata directly from Supabase Auth server to guarantee latest state
        try {
          const { data: freshUser } = await supabase.auth.getUser();
          if (freshUser?.user?.user_metadata) {
            meta = { ...meta, ...freshUser.user.user_metadata };
          }
        } catch { }

        const storedVerified = getStoredVerified(userId, email);
        const storedPhoto = storedVerified?.photo || null;

        const { data: profile } = await supabase
          .from('users')
          .select('*')
          .eq('id', userId)
          .single();

        // Fallback via same-origin API if direct Supabase browser query fails
        let resolvedProfile = profile;
        if (!resolvedProfile) {
          try {
            const { data: sess } = await supabase.auth.getSession();
            if (sess?.session?.access_token) {
              const meRes = await fetch('/api/auth/me', {
                cache: 'no-store',
                headers: { Authorization: `Bearer ${sess.session.access_token}` },
              });
              if (meRes.ok) {
                const meJson = await meRes.json().catch(() => null);
                if (meJson?.success && meJson.user) resolvedProfile = meJson.user;
              }
            }
          } catch { }
        }

        const effectiveNin = (resolvedProfile?.nin || meta.nin || storedVerified?.nin) ? String(resolvedProfile?.nin || meta.nin || storedVerified?.nin).replace(/\D/g, '') : undefined;
        const slicedNin = effectiveNin && effectiveNin.length >= 10 ? effectiveNin.slice(-10) : '';

        const rawAcct = resolvedProfile?.monnify_account_number || meta.monnify_account_number || storedVerified?.accountNumber;
        const acctNum = rawAcct && rawAcct !== '6693364852' && rawAcct !== slicedNin ? String(rawAcct).slice(-10) : undefined;

        // 2. Resolve photo with multi-tier persistence (Auth Metadata -> Local Cache -> Verification History by user OR NIN)
        let photo =
          meta.nin_photo ||
          meta.photo ||
          storedPhoto ||
          storedVerified?.photo ||
          undefined;

        if (!photo && (effectiveNin || userId || email)) {
          try {
            // Strictly look up THIS user's KYC NIN photo (nin_account row or exact effectiveNin),
            // never a random customer lookup done by an agent.
            let vhQuery = supabase
              .from('verification_history')
              .select('photo_data, reply')
              .eq('success', true);
            if (effectiveNin) {
              vhQuery = vhQuery.eq('query_value', effectiveNin);
            } else if (userId) {
              vhQuery = vhQuery.eq('service_type', 'nin_account').eq('user_id', userId);
            } else if (email) {
              vhQuery = vhQuery.eq('service_type', 'nin_account').ilike('user_email', email);
            }
            const { data: vhRows } = await vhQuery.order('created_at', { ascending: false }).limit(8);
            if (vhRows && vhRows.length > 0) {
              for (const row of vhRows) {
                if (row.photo_data) {
                  photo = row.photo_data;
                  break;
                }
                if (row.reply) {
                  try {
                    const parsed = typeof row.reply === 'string' ? JSON.parse(row.reply) : row.reply;
                    if (parsed?.photo) {
                      photo = parsed.photo;
                      break;
                    }
                  } catch { }
                }
              }
            }
          } catch { }
        }

        // If still no photo and user has a verified account/NIN, fetch from dedicated account API (auto-hydrates cached photo)
        if (!photo && (effectiveNin || acctNum)) {
          try {
            const acctRes = await fetch(`/api/monnify-reserve-account/?userId=${encodeURIComponent(userId)}&email=${encodeURIComponent(email)}`);
            if (acctRes.ok) {
              const acctJson = await acctRes.json().catch(() => null);
              if (acctJson?.data?.photo) {
                photo = acctJson.data.photo;
              }
            }
          } catch { }
        }

        // Do not store photo in shared global localStorage; cache only inside user-scoped storage if needed
        if (photo && typeof window !== 'undefined' && userId) {
          try {
            const existingRaw = localStorage.getItem(`nin_verified_data_${userId}`);
            if (existingRaw) {
              const existingParsed = JSON.parse(existingRaw);
              if (existingParsed?.userId === userId) {
                localStorage.setItem(`nin_verified_data_${userId}`, JSON.stringify({ ...existingParsed, photo }));
              }
            }
          } catch { }
        }

        const isUserVerified = Boolean(
          Boolean(photo) ||
          (acctNum && (
            meta.nin_verified ||
            resolvedProfile?.kyc_status === 'verified' ||
            (storedVerified && storedVerified.kycStatus === 'verified')
          )) ||
          Boolean(meta.nin_verified)
        );

        const fullName = resolvedProfile?.full_name || meta.full_name || email.split('@')[0];
        const nameParts = fullName.split(' ');

        const bankName = isUserVerified ? (resolvedProfile?.monnify_bank_name || meta.monnify_bank_name || storedVerified?.bankName || 'Moniepoint') : undefined;
        const acctRef = isUserVerified ? (resolvedProfile?.monnify_account_reference || meta.monnify_account_reference || storedVerified?.accountReference) : undefined;
        const rawStoredAcctName = meta.monnify_account_name || storedVerified?.accountName || undefined;
        const acctName =
          isUserVerified && rawStoredAcctName && !/\bMYNINVERIFY$/i.test(String(rawStoredAcctName).trim())
            ? String(rawStoredAcctName).trim()
            : undefined;

        const userObj: UserProfile = {
          id: userId,
          email: email,
          full_name: fullName,
          firstname: (resolvedProfile?.firstname || nameParts[0] || email.split('@')[0]),
          lastname: (resolvedProfile?.surname || resolvedProfile?.lastname || nameParts.slice(1).join(' ') || ''),
          role: (resolvedProfile?.role as UserRole) || (meta.role as UserRole) || (email.toLowerCase().trim() === 'brinoekanem@gmail.com' ? 'admin' : 'agent'),
          wallet_balance: resolvedProfile?.wallet_balance || 0,
          agent_nin_price: resolvedProfile?.agent_nin_price,
          agent_bvn_price: resolvedProfile?.agent_bvn_price,
          created_at: resolvedProfile?.created_at,
          nin: effectiveNin,
          phone: resolvedProfile?.phone_number || meta.phone_number,
          photo: photo,
          nin_photo: photo,
          monnify_account_number: acctNum,
          monnify_bank_name: bankName,
          monnify_account_reference: acctRef,
          monnify_account_name: acctName,
          kyc_status: isUserVerified ? 'verified' : (resolvedProfile?.kyc_status || 'none'),
          user_metadata: {
            ...meta,
            nin_verified: isUserVerified,
            nin: effectiveNin,
            nin_photo: photo,
            photo: photo,
            monnify_account_number: acctNum,
            monnify_bank_name: bankName,
            monnify_account_name: acctName,
          },
        };
        store.dispatch(setAuthUser(userObj));
      } catch (err) {
        console.warn('Profile fetch fallback:', err);
        const fallbackObj: UserProfile = {
          id: userId,
          email: email,
          full_name: email,
          firstname: email.split('@')[0],
          lastname: '',
          role: 'agent',
          wallet_balance: 0,
        };
        store.dispatch(setAuthUser(fallbackObj));
      }
    }

    const isLocalhost =
      typeof window !== 'undefined' &&
      (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');

    const getDevUser = (): UserProfile => {
      const devStored = getStoredVerified('00000000-0000-0000-0000-000000000001', 'developer@example.com');
      const devPhoto = devStored?.photo || undefined;
      const isDevVerified = Boolean(devStored?.accountNumber && devStored?.kycStatus === 'verified');
      const devCitizenName =
        devStored?.citizenName && !/\bMYNINVERIFY$/i.test(String(devStored.citizenName))
          ? devStored.citizenName
          : undefined;
      return {
        id: '00000000-0000-0000-0000-000000000001',
        email: 'developer@example.com',
        full_name: devCitizenName || 'Developer Admin',
        firstname: (devCitizenName || 'Developer').split(' ')[0],
        lastname: devCitizenName ? devCitizenName.split(' ').slice(1).join(' ') : 'Admin',
        role: 'admin',
        wallet_balance: 50000,
        nin: devStored?.nin,
        photo: devPhoto,
        nin_photo: devPhoto,
        monnify_account_number: devStored?.accountNumber,
        monnify_bank_name: devStored?.bankName,
        monnify_account_name: devStored?.accountName,
        monnify_account_reference: devStored?.accountReference,
        kyc_status: isDevVerified ? 'verified' : 'none',
        user_metadata: {
          nin_verified: isDevVerified,
          nin: devStored?.nin,
          nin_citizen_name: devCitizenName,
          nin_photo: devPhoto,
          photo: devPhoto,
          monnify_account_number: devStored?.accountNumber,
          monnify_bank_name: devStored?.bankName,
          monnify_account_name: devStored?.accountName,
        },
      };
    };

    async function initSession() {
      try {
        store.dispatch(setAuthLoading(true));

        // Check 12-hour inactivity timeout on initial session restore
        if (typeof window !== 'undefined') {
          const storedActivity = localStorage.getItem(LAST_ACTIVITY_KEY);
          if (storedActivity) {
            const elapsed = Date.now() - parseInt(storedActivity, 10);
            if (elapsed >= INACTIVITY_TIMEOUT_MS) {
              console.log('[Auth] Session expired due to 12 hours of inactivity.');
              localStorage.removeItem(LAST_ACTIVITY_KEY);
              sessionStorage.setItem(INACTIVITY_FLAG_KEY, 'true');
              await supabase.auth.signOut();
              store.dispatch(clearAuth());
              store.dispatch(setAuthLoading(false));
              return;
            }
          }
        }

        const { data: { session } } = await supabase.auth.getSession();
        if (session && session.user && session.user.email) {
          if (typeof window !== 'undefined') {
            localStorage.setItem(LAST_ACTIVITY_KEY, Date.now().toString());
          }
          await fetchAndSetUser(session.user.id, session.user.email, session.user);
        } else if (isLocalhost) {
          store.dispatch(setAuthUser(getDevUser()));
        } else {
          store.dispatch(clearAuth());
        }
      } catch (err) {
        console.warn('Session restore error:', err);
        if (isLocalhost) {
          store.dispatch(setAuthUser(getDevUser()));
        } else {
          store.dispatch(clearAuth());
        }
      } finally {
        store.dispatch(setAuthLoading(false));
      }
    }

    let activeWalletChannel: any = null;
    let balanceSyncInterval: any = null;
    let activeSessionUserId: string | null = null;

    const syncLiveWalletBalance = async (targetUserId?: string) => {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (!session?.access_token) return;
        const meRes = await fetch('/api/auth/me', {
          cache: 'no-store',
          headers: { Authorization: `Bearer ${session.access_token}` },
        });
        if (meRes.ok) {
          const meJson = await meRes.json().catch(() => null);
          if (meJson?.success && meJson.user?.wallet_balance !== undefined) {
            store.dispatch(updateWalletBalance(Number(meJson.user.wallet_balance) || 0));
            return;
          }
        }
        if (targetUserId) {
          const { data: uRow } = await supabase
            .from('users')
            .select('wallet_balance')
            .eq('id', targetUserId)
            .maybeSingle();
          if (uRow && uRow.wallet_balance !== undefined) {
            store.dispatch(updateWalletBalance(Number(uRow.wallet_balance) || 0));
          }
        }
      } catch {}
    };

    const attachWalletLiveSync = (userId: string) => {
      if (activeSessionUserId === userId && activeWalletChannel) return;
      activeSessionUserId = userId;
      if (activeWalletChannel) {
        supabase.removeChannel(activeWalletChannel);
        activeWalletChannel = null;
      }
      if (balanceSyncInterval) {
        clearInterval(balanceSyncInterval);
        balanceSyncInterval = null;
      }
      activeWalletChannel = supabase
        .channel(`wallet-live-${userId}`)
        .on(
          'postgres_changes',
          { event: 'UPDATE', schema: 'public', table: 'users', filter: `id=eq.${userId}` },
          (payload: any) => {
            if (payload?.new?.wallet_balance !== undefined) {
              store.dispatch(updateWalletBalance(Number(payload.new.wallet_balance) || 0));
            }
          }
        )
        .subscribe();

      // Silent safety poll on open tab every 12s in case Realtime socket throttles
      balanceSyncInterval = setInterval(() => {
        if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
          syncLiveWalletBalance(userId);
        }
      }, 12000);
    };

    const detachWalletLiveSync = () => {
      activeSessionUserId = null;
      if (activeWalletChannel) {
        supabase.removeChannel(activeWalletChannel);
        activeWalletChannel = null;
      }
      if (balanceSyncInterval) {
        clearInterval(balanceSyncInterval);
        balanceSyncInterval = null;
      }
    };

    const handleWindowFocusSync = () => {
      if (activeSessionUserId) {
        syncLiveWalletBalance(activeSessionUserId);
      }
    };
    if (typeof window !== 'undefined') {
      window.addEventListener('focus', handleWindowFocusSync);
    }

    initSession();

    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session?.user?.id) attachWalletLiveSync(session.user.id);
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (event, session) => {
      if (event === 'SIGNED_IN' && typeof window !== 'undefined') {
        localStorage.setItem(LAST_ACTIVITY_KEY, Date.now().toString());
        sessionStorage.removeItem(INACTIVITY_FLAG_KEY);
      }
      if (session && session.user && session.user.email) {
        await fetchAndSetUser(session.user.id, session.user.email, session.user);
        attachWalletLiveSync(session.user.id);
      } else {
        detachWalletLiveSync();
        if (isLocalhost) {
          store.dispatch(setAuthUser(getDevUser()));
        } else {
          store.dispatch(clearAuth());
        }
      }
    });

    return () => {
      subscription.unsubscribe();
      detachWalletLiveSync();
      if (typeof window !== 'undefined') {
        window.removeEventListener('focus', handleWindowFocusSync);
      }
    };
  }, []);

  return <>{children}</>;
}

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <Provider store={store}>
      <AuthStateSync>
        <InactivityTracker />
        {children}
      </AuthStateSync>
    </Provider>
  );
}
