import { NextRequest, NextResponse } from 'next/server';
import { getAuthenticatedUser, getSupabaseServer } from '@/lib/supabase/server';
import { reserveVirtualAccountForUser, fetchMonnifyReservedAccount } from '@/lib/monnify';
import { deductUserWallet, resolveOrProvisionUserRecord } from '@/lib/supabase/wallet';

const attemptedBackfillNins = new Map<string, number>();

function extractCitizenFromAgeVerify(root: any) {
  const list: Record<string, any>[] = [];
  const visited = new Set<any>();
  const walk = (obj: any) => {
    if (!obj || typeof obj !== 'object' || visited.has(obj)) return;
    visited.add(obj);
    if (Array.isArray(obj)) {
      for (const item of obj) walk(item);
    } else {
      list.push(obj);
      for (const k of Object.keys(obj)) {
        if (obj[k] && typeof obj[k] === 'object') walk(obj[k]);
      }
    }
  };
  walk(root);

  const pick = (keys: string[]) => {
    const lower = keys.map((k) => k.toLowerCase());
    for (const obj of list) {
      for (const prop of Object.keys(obj)) {
        if (lower.includes(prop.toLowerCase())) {
          const val = obj[prop];
          if (val !== undefined && val !== null && typeof val !== 'object') {
            const s = String(val).trim();
            if (s && s !== 'null' && s !== 'undefined') return s;
          }
        }
      }
    }
    return '';
  };

  let fn = pick(['firstName', 'first_name', 'firstname', 'given_name', 'givenName', 'fname']);
  let mn = pick(['middleName', 'middle_name', 'middlename', 'other_name', 'otherName', 'othername', 'mname']);
  let ln = pick(['surname', 'lastName', 'last_name', 'lastname', 'family_name', 'familyName', 'lname']);
  if (!fn || !ln) {
    const full = pick(['name', 'fullName', 'full_name', 'applicant_name', 'customer_name']);
    if (full && full.includes(' ')) {
      const parts = full.split(/\s+/).filter(Boolean);
      if (!ln && parts[0]) ln = parts[0];
      if (!fn && parts[1]) fn = parts[1];
      if (!mn && parts[2]) mn = parts.slice(2).join(' ');
    }
  }
  const rawPic = pick([
    'photo',
    'image',
    'base64Image',
    'picture',
    'photo_base64',
    'image_base64',
    'bvn_photo',
    'face_image',
    'face',
    'avatar',
    'photograph',
    'passport',
    'passport_photo',
    'photo_url',
    'image_url',
  ]);
  return {
    firstName: fn,
    middleName: mn,
    lastName: ln,
    fullName: [fn, mn, ln].filter(Boolean).join(' ').trim(),
    photo: normalizePhotoDataUri(rawPic),
  };
}

function normalizePhotoDataUri(raw: any): string {
  if (!raw || typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed || trimmed === 'null' || trimmed === 'undefined') return '';
  if (
    trimmed.startsWith('data:image/') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('/img/') ||
    trimmed.startsWith('/slip/') ||
    trimmed.startsWith('/api/')
  ) {
    return trimmed;
  }
  const cleanB64 = trimmed.replace(/[\r\n\s"']/g, '');
  if (!cleanB64) return '';
  if (cleanB64.startsWith('iVBOR')) return `data:image/png;base64,${cleanB64}`;
  return `data:image/jpeg;base64,${cleanB64}`;
}

export async function GET(request: NextRequest) {
  try {
    const authHeader = request.headers.get('Authorization') || request.headers.get('authorization') || '';
    const authUser = await getAuthenticatedUser(request, authHeader);
    const { searchParams } = new URL(request.url);
    const queryUserId = searchParams.get('userId') || '';
    const queryEmail = searchParams.get('email') || '';

    const effectiveUserId = authUser?.id || queryUserId;
    const effectiveEmail = authUser?.email || queryEmail;

    if (
      (!effectiveUserId && !effectiveEmail) ||
      (!authUser &&
        (effectiveUserId === '00000000-0000-0000-0000-000000000001' ||
          effectiveUserId === 'dev-local-user-id' ||
          effectiveEmail.toLowerCase().trim() === 'developer@example.com'))
    ) {
      return NextResponse.json({
        success: true,
        hasAccount: false,
        requiresVerification: true,
        data: null,
      });
    }

    const supabase = getSupabaseServer();
    let accountData: any = null;
    let slicedNin: string | null = null;
    let meta: any = {};

    // 1. Resolve Auth UUID from public.users if not provided
    let resolvedUserId = effectiveUserId;
    if (!resolvedUserId && effectiveEmail) {
      try {
        const { data: uRow } = await supabase
          .from('users')
          .select('id')
          .ilike('email', effectiveEmail)
          .maybeSingle();
        if (uRow?.id) resolvedUserId = uRow.id;
      } catch {}
    }

    // 2. Check auth.users user_metadata by ID
    if (resolvedUserId) {
      try {
        const { data: authData } = await supabase.auth.admin.getUserById(resolvedUserId);
        if (authData?.user?.user_metadata) {
          meta = authData.user.user_metadata;
        }
      } catch {}
    }

    // Fallback: search auth users by email if still not found
    if (!meta.monnify_account_number && effectiveEmail) {
      try {
        const { data: listRes } = await supabase.auth.admin.listUsers({ page: 1, perPage: 1000 });
        const found = listRes?.users?.find(
          (u) => u.email && u.email.toLowerCase() === effectiveEmail.toLowerCase()
        );
        if (found?.user_metadata) {
          meta = found.user_metadata;
          if (!resolvedUserId) resolvedUserId = found.id;
        }
      } catch {}
    }

    const userNin = meta.nin && String(meta.nin).replace(/\D/g, '').length >= 10
      ? String(meta.nin).replace(/\D/g, '')
      : null;
    slicedNin = userNin && userNin.length >= 10 ? userNin.slice(-10) : null;

    let userPhoto = normalizePhotoDataUri(meta.nin_photo || meta.photo || '');
    const cleanMetaCitizenName =
      meta.nin_citizen_name && !/\bMYNINVERIFY$/i.test(String(meta.nin_citizen_name).trim())
        ? String(meta.nin_citizen_name).trim()
        : '';
    const citizenName = (cleanMetaCitizenName || meta.full_name || authUser?.full_name || effectiveEmail.split('@')[0] || 'CITIZEN').trim();

    // If photo is not in metadata, query verification_history strictly for THIS user's KYC NIN (nin_account or userNin)
    if (!userPhoto && (userNin || resolvedUserId || effectiveEmail)) {
      try {
        let vhQuery = supabase
          .from('verification_history')
          .select('photo_data, reply')
          .eq('service_type', 'nin_account')
          .eq('success', true);
        if (resolvedUserId) {
          vhQuery = vhQuery.eq('user_id', resolvedUserId);
        } else if (effectiveEmail) {
          vhQuery = vhQuery.ilike('user_email', effectiveEmail);
        } else if (userNin) {
          vhQuery = vhQuery.eq('query_value', userNin);
        }
        const { data: vhRows } = await vhQuery.order('created_at', { ascending: false }).limit(5);
        if (vhRows && vhRows.length > 0) {
          for (const row of vhRows) {
            if (row.photo_data) {
              userPhoto = normalizePhotoDataUri(row.photo_data);
              if (userPhoto) break;
            }
            if (row.reply) {
              try {
                const parsed = typeof row.reply === 'string' ? JSON.parse(row.reply) : row.reply;
                if (parsed?.photo) {
                  userPhoto = normalizePhotoDataUri(parsed.photo);
                  if (userPhoto) break;
                }
              } catch {}
            }
          }
        }
      } catch {}
    }

    if (!userPhoto && userNin) {
      try {
        const { data: ninPhotoRows } = await supabase
          .from('verification_history')
          .select('photo_data, reply')
          .eq('query_value', userNin)
          .eq('success', true)
          .order('created_at', { ascending: false })
          .limit(5);
        if (ninPhotoRows && ninPhotoRows.length > 0) {
          for (const row of ninPhotoRows) {
            if (row.photo_data) {
              userPhoto = normalizePhotoDataUri(row.photo_data);
              if (userPhoto) break;
            }
            if (row.reply) {
              try {
                const parsed = typeof row.reply === 'string' ? JSON.parse(row.reply) : row.reply;
                if (parsed?.photo) {
                  userPhoto = normalizePhotoDataUri(parsed.photo);
                  if (userPhoto) break;
                }
              } catch {}
            }
          }
        }
      } catch {}
    }

    if (
      meta.monnify_account_number &&
      meta.monnify_account_number !== '6693364852' &&
      meta.monnify_account_number.length >= 10 &&
      (!slicedNin || meta.monnify_account_number !== slicedNin)
    ) {
      const cleanAcct = meta.monnify_account_number.slice(-10);
      const accountRef = meta.monnify_account_reference || (effectiveUserId ? `MNV_${effectiveUserId.replace(/-/g, '').slice(0, 14).toUpperCase()}` : `MNV_${cleanAcct}`);
      let officialAccountName = String(meta.monnify_account_name || '').trim();
      let officialBankName = meta.monnify_bank_name || 'Moniepoint';

      // Self-heal stale, unprefixed (e.g. "EDI"), or missing account name directly from Monnify so site matches bank apps exactly
      if (!officialAccountName || !officialAccountName.includes('-') || /\bMYNINVERIFY$/i.test(officialAccountName)) {
        const synced = await fetchMonnifyReservedAccount(accountRef);
        if (synced?.accountName) {
          officialAccountName = synced.accountName;
          officialBankName = synced.bankName || officialBankName;
          if (resolvedUserId) {
            try {
              await supabase.auth.admin.updateUserById(resolvedUserId, {
                user_metadata: {
                  monnify_account_name: officialAccountName,
                  monnify_bank_name: officialBankName,
                  monnify_account_reference: synced.accountReference || accountRef,
                },
              });
            } catch {}
          }
        }
      }

      // Auto-hydrate missing NIN photo once for previously verified accounts & cache permanently in verification_history
      let hydratedCitizenName = '';
      const lastAttempt = (userNin ? attemptedBackfillNins.get(userNin) : 0) || 0;
      const cooldownPassed = Date.now() - lastAttempt > 10 * 60 * 1000;
      if (!userPhoto && userNin && userNin.length === 11 && cooldownPassed) {
        attemptedBackfillNins.set(userNin, Date.now());
        const ageApiKey = (process.env.AGE_VERIFY_API_KEY || '').trim();
        if (ageApiKey && !ageApiKey.startsWith('YOUR_')) {
          try {
            const vRes = await fetch('https://ageverify.com.ng/api/v1/verify.php', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${ageApiKey}`,
                'x-api-key': ageApiKey,
              },
              body: JSON.stringify({
                api_key: ageApiKey,
                apiKey: ageApiKey,
                key: ageApiKey,
                service: 'nin',
                nin: userNin,
                number: userNin,
                slip_type: 'premium',
              }),
            });
            const vData = await vRes.json().catch(() => null);
            const extracted = extractCitizenFromAgeVerify(vData);
            const normPic = extracted.photo;
            const fn = extracted.firstName;
            const mn = extracted.middleName;
            const ln = extracted.lastName;
            hydratedCitizenName = extracted.fullName;
            if (!normPic) {
              console.warn(
                'Backfill NIN photo returned no image for',
                effectiveEmail || userNin,
                'HTTP',
                vRes.status,
                'topKeys=',
                Object.keys(vData || {}),
                'dataKeys=',
                Object.keys((Array.isArray(vData?.data) ? vData.data[0] : vData?.data) || {})
              );
            }
            if (normPic) {
              userPhoto = normPic;
              const auditPayload = {
                photo: normPic,
                citizenName: hydratedCitizenName || citizenName,
                accountNumber: cleanAcct,
                bankName: officialBankName,
                accountName: officialAccountName,
                nin: userNin,
              };
              const { data: existingVhRow } = await supabase
                .from('verification_history')
                .select('id')
                .eq('service_type', 'nin_account')
                .eq('query_value', userNin)
                .order('created_at', { ascending: false })
                .limit(1)
                .maybeSingle();

              if (existingVhRow?.id) {
                await supabase
                  .from('verification_history')
                  .update({
                    photo_data: normPic,
                    first_name: fn || undefined,
                    middle_name: mn || undefined,
                    last_name: ln || undefined,
                    reply: JSON.stringify(auditPayload),
                  })
                  .eq('id', existingVhRow.id);
              } else {
                await supabase.from('verification_history').insert({
                  user_id: resolvedUserId || null,
                  user_email: effectiveEmail || '',
                  service_type: 'nin_account',
                  query_value: userNin,
                  first_name: fn || null,
                  middle_name: mn || null,
                  last_name: ln || null,
                  amount_charged: 0,
                  success: true,
                  status: 'success',
                  reference: accountRef,
                  photo_data: normPic,
                  reply: JSON.stringify(auditPayload),
                  created_at: new Date().toISOString(),
                });
              }

              if (resolvedUserId && hydratedCitizenName) {
                await supabase.auth.admin.updateUserById(resolvedUserId, {
                  user_metadata: { nin_citizen_name: hydratedCitizenName },
                });
              }
            }
          } catch (hydrateErr) {
            console.warn('Backfill NIN photo notice:', hydrateErr);
          }
        }
      }

      const finalCitizenName =
        hydratedCitizenName ||
        (meta.nin_citizen_name && !/\bMYNINVERIFY$/i.test(String(meta.nin_citizen_name)) ? meta.nin_citizen_name : citizenName);

      accountData = {
        accountNumber: cleanAcct,
        bankName: officialBankName,
        accountReference: accountRef,
        accountName: officialAccountName || finalCitizenName,
        citizenName: finalCitizenName,
        kycStatus: meta.kyc_status || 'verified',
        photo: userPhoto,
      };
    }

    return NextResponse.json({
      success: true,
      hasAccount: !!accountData,
      requiresVerification: !accountData,
      data: accountData,
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message || 'Server error' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const authHeader = request.headers.get('Authorization') || request.headers.get('authorization') || '';
    const authUser = await getAuthenticatedUser(request, authHeader);

    const targetUserId = String(authUser?.id || body.userId || '').trim();
    const targetEmail = String(authUser?.email || body.customerEmail || '').trim();
    const targetName = authUser?.full_name || body.customerName || (targetEmail ? targetEmail.split('@')[0] : 'CUSTOMER');

    if (!targetUserId || !targetEmail) {
      return NextResponse.json(
        { success: false, error: 'Unauthorized access. Valid session login token is required.' },
        { status: 401 }
      );
    }

    const { nin } = body;
    const cleanNin = String(nin || '').replace(/\D/g, '').trim();

    if (!cleanNin || cleanNin.length !== 11) {
      return NextResponse.json(
        { success: false, error: 'Please enter a valid 11-digit National Identity Number (NIN).' },
        { status: 400 }
      );
    }

    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    const isNonProd = process.env.NODE_ENV !== 'production';
    const hostHdr = (request.headers.get('host') || '').toLowerCase();
    const isLocalHost =
      hostHdr.startsWith('localhost') ||
      hostHdr.startsWith('127.0.0.1') ||
      request.nextUrl?.hostname === 'localhost' ||
      request.nextUrl?.hostname === '127.0.0.1';
    const isDevDummyUser =
      targetUserId === '00000000-0000-0000-0000-000000000001' ||
      targetUserId === 'dev-local-user-id' ||
      targetEmail.toLowerCase() === 'developer@example.com';
    const isLocalDevSession = !authUser && isNonProd && isLocalHost && isDevDummyUser;

    const supabase = getSupabaseServer();
    const userRow = isLocalDevSession
      ? null
      : await resolveOrProvisionUserRecord(
          targetUserId,
          targetEmail,
          authUser
            ? {
                id: authUser.id,
                email: authUser.email,
                role: authUser.role,
                full_name: authUser.full_name,
              }
            : undefined
        );

    if (!userRow && !isLocalDevSession) {
      return NextResponse.json(
        {
          success: false,
          error: 'User wallet record not found. Please log out and sign in again to refresh your account.',
        },
        { status: 404 }
      );
    }

    const effectiveUserId = userRow?.id || targetUserId;

    // 2. Return existing steady virtual account immediately without charging again
    const metaFirstName = (authUser?.full_name || targetName || '').split(' ')[0].replace(/[^a-zA-Z]/g, '').toUpperCase().trim() || 'CUSTOMER';
    if (uuidRegex.test(effectiveUserId) && !isLocalDevSession) {
      try {
        const { data: existingAuth } = await supabase.auth.admin.getUserById(effectiveUserId);
        const existingMeta = existingAuth?.user?.user_metadata || {};
        const prevAcct = String(existingMeta.monnify_account_number || '').trim();
        const prevNinSlice = cleanNin.slice(-10);
        if (prevAcct.length >= 10 && prevAcct !== '6693364852' && prevAcct !== prevNinSlice) {
          const prevRef = existingMeta.monnify_account_reference || `MNV_${effectiveUserId.replace(/-/g, '').slice(0, 14).toUpperCase()}`;
          let officialName = String(existingMeta.monnify_account_name || '').trim();
          let officialBank = existingMeta.monnify_bank_name || 'Moniepoint';
          if (!officialName || !officialName.includes('-') || /\bMYNINVERIFY$/i.test(officialName)) {
            const synced = await fetchMonnifyReservedAccount(prevRef);
            if (synced?.accountName) {
              officialName = synced.accountName;
              officialBank = synced.bankName || officialBank;
              try {
                await supabase.auth.admin.updateUserById(effectiveUserId, {
                  user_metadata: {
                    monnify_account_name: officialName,
                    monnify_bank_name: officialBank,
                  },
                });
              } catch {}
            }
          }
          let existingPhoto = normalizePhotoDataUri(existingMeta.nin_photo || existingMeta.photo || '');
          if (!existingPhoto) {
            try {
              const { data: vhPhotoRows } = await supabase
                .from('verification_history')
                .select('photo_data, reply')
                .or(`user_id.eq.${effectiveUserId},query_value.eq.${cleanNin}`)
                .eq('success', true)
                .order('created_at', { ascending: false })
                .limit(5);
              for (const r of vhPhotoRows || []) {
                if (r.photo_data) {
                  existingPhoto = normalizePhotoDataUri(r.photo_data);
                  if (existingPhoto) break;
                }
                if (r.reply) {
                  try {
                    const p = typeof r.reply === 'string' ? JSON.parse(r.reply) : r.reply;
                    if (p?.photo) {
                      existingPhoto = normalizePhotoDataUri(p.photo);
                      if (existingPhoto) break;
                    }
                  } catch {}
                }
              }
            } catch {}
          }
          return NextResponse.json({
            success: true,
            alreadyVerified: true,
            message: 'Dedicated virtual account is already active.',
            new_balance: userRow?.wallet_balance ?? authUser?.wallet_balance ?? 0,
            data: {
              accountNumber: prevAcct.slice(-10),
              bankName: officialBank,
              accountName: officialName || existingMeta.nin_citizen_name || targetName.toUpperCase(),
              citizenName: existingMeta.nin_citizen_name || targetName,
              accountReference: prevRef,
              kycStatus: 'verified',
              photo: existingPhoto,
            },
          });
        }
      } catch {}
    }

    // 3. Enforce normal role-based NIN verification pricing (Admin: ₦100, Agent: ₦150, Operator: ₦200)
    const normalizedEmail = String(targetEmail || '').toLowerCase().trim();
    const effectiveRole = String(userRow?.role || authUser?.role || '').toLowerCase().trim();
    const isAdmin = normalizedEmail === 'brinoekanem@gmail.com' || effectiveRole === 'admin';
    const isAgent = !isAdmin && effectiveRole === 'agent';
    const costToCharge = isAdmin ? 100 : isAgent ? 150 : 200;

    const dbBalance =
      userRow && userRow.wallet_balance !== null && userRow.wallet_balance !== undefined
        ? Number(userRow.wallet_balance)
        : NaN;
    const bodyBal = Number(body.walletBalance);
    const currentBalance = Number.isFinite(dbBalance)
      ? dbBalance
      : isLocalDevSession
        ? (Number.isFinite(bodyBal) ? bodyBal : 50000)
        : (authUser?.wallet_balance ?? 0);

    if (currentBalance < costToCharge) {
      return NextResponse.json(
        {
          success: false,
          error: `Insufficient wallet balance. NIN verification fee is ₦${costToCharge.toLocaleString()} (Your balance: ₦${currentBalance.toLocaleString()}). Please fund your wallet.`,
        },
        { status: 402 }
      );
    }

    // 4. Verify NIN via verification_history cache first, or call AgeVerify to verify NIN & retrieve citizen photo
    let verifiedCitizenName = targetName;
    let verifiedPhoto = '';
    let extractedFirstName = '';
    let ninVerifiedWithGateway = false;

    try {
      const { data: ninAcctRows } = await supabase
        .from('verification_history')
        .select('first_name, middle_name, last_name, photo_data, reply')
        .eq('query_value', cleanNin)
        .eq('service_type', 'nin_account')
        .eq('success', true)
        .order('created_at', { ascending: false })
        .limit(5);

      const { data: vhRows } = await supabase
        .from('verification_history')
        .select('first_name, middle_name, last_name, photo_data, reply')
        .eq('query_value', cleanNin)
        .eq('success', true)
        .order('created_at', { ascending: false })
        .limit(5);

      const combinedRows = [...(ninAcctRows || []), ...(vhRows || [])];
      if (combinedRows.length > 0) {
        for (const vhMatch of combinedRows) {
          if (!extractedFirstName && vhMatch.first_name) {
            extractedFirstName = vhMatch.first_name;
            verifiedCitizenName = [vhMatch.first_name, vhMatch.middle_name, vhMatch.last_name]
              .filter(Boolean)
              .join(' ')
              .trim();
            ninVerifiedWithGateway = true;
          }
          if (!verifiedPhoto && vhMatch.photo_data) {
            verifiedPhoto = normalizePhotoDataUri(vhMatch.photo_data);
          }
          if (!verifiedPhoto && vhMatch.reply) {
            try {
              const parsed = typeof vhMatch.reply === 'string' ? JSON.parse(vhMatch.reply) : vhMatch.reply;
              const foundPic = parsed?.photo || parsed?.image || parsed?.data?.photo || parsed?.passport;
              if (foundPic) {
                verifiedPhoto = normalizePhotoDataUri(foundPic);
                ninVerifiedWithGateway = true;
              }
              if (!extractedFirstName && parsed?.citizenName) {
                verifiedCitizenName = String(parsed.citizenName).trim();
              }
            } catch {}
          }
          if (verifiedPhoto && extractedFirstName) break;
        }
      }
    } catch (vhErr) {
      console.warn('Verification history lookup notice:', vhErr);
    }

    const ageApiKey = (process.env.AGE_VERIFY_API_KEY || '').trim();
    const hasActiveAgeKey = Boolean(ageApiKey && !ageApiKey.startsWith('YOUR_'));

    if (!ninVerifiedWithGateway || !verifiedPhoto) {
      if (!hasActiveAgeKey) {
        if (!ninVerifiedWithGateway) {
          return NextResponse.json(
            {
              success: false,
              error: 'NIN verification gateway key is not configured locally. Your wallet was not debited.',
            },
            { status: 500 }
          );
        }
      } else {
        try {
          const verifyHeaders: Record<string, string> = {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${ageApiKey}`,
            'x-api-key': ageApiKey,
          };
          const verifyRes = await fetch('https://ageverify.com.ng/api/v1/verify.php', {
            method: 'POST',
            headers: verifyHeaders,
            body: JSON.stringify({
              api_key: ageApiKey,
              apiKey: ageApiKey,
              key: ageApiKey,
              service: 'nin',
              nin: cleanNin,
              number: cleanNin,
              slip_type: 'premium',
            }),
          });
          const verifyData = await verifyRes.json().catch(() => null);
          const isOk =
            verifyRes.ok &&
            verifyData &&
            verifyData.status !== false &&
            verifyData.status !== 'failed' &&
            verifyData.status !== 'error' &&
            (verifyData.success === true ||
              verifyData.status === true ||
              verifyData.status === 'success' ||
              (verifyData.data && typeof verifyData.data === 'object' && Object.keys(verifyData.data).length > 0));

          if (!isOk) {
            if (!ninVerifiedWithGateway) {
              const gatewayMsg =
                verifyData?.message ||
                verifyData?.error ||
                'The provided 11-digit NIN could not be verified with NIMC. Your wallet was not debited.';
              return NextResponse.json(
                { success: false, error: gatewayMsg },
                { status: 400 }
              );
            }
          } else {
            ninVerifiedWithGateway = true;
            const extracted = extractCitizenFromAgeVerify(verifyData);
            if (extracted.firstName || extracted.lastName) {
              extractedFirstName = extracted.firstName;
              verifiedCitizenName = extracted.fullName;
            }
            if (extracted.photo) {
              verifiedPhoto = extracted.photo;
            }
          }
        } catch (e: any) {
          if (!ninVerifiedWithGateway) {
            return NextResponse.json(
              {
                success: false,
                error: `NIN verification gateway error: ${e?.message || 'Unable to verify NIN'}. Your wallet was not debited.`,
              },
              { status: 502 }
            );
          }
        }
      }
    }

    // 5. Extract clean verified first name for Monnify account reservation
    const cleanFirst = (
      extractedFirstName ||
      userRow?.full_name?.split(' ')[0] ||
      verifiedCitizenName.split(' ')[0] ||
      targetName.split(' ')[0] ||
      'CUSTOMER'
    ).replace(/[^a-zA-Z]/g, '').toUpperCase().trim() || 'CUSTOMER';

    // Normalize photo cleanly to valid Data URI
    verifiedPhoto = normalizePhotoDataUri(verifiedPhoto);

    // 6. Verify NIN via NIBSS and reserve unique dedicated virtual account directly on Monnify
    const accountResult = await reserveVirtualAccountForUser({
      userId: effectiveUserId,
      customerEmail: targetEmail,
      customerName: verifiedCitizenName || targetName,
      customerFirstName: cleanFirst,
      nin: cleanNin,
    });

    if (!accountResult || (accountResult as any).error || !accountResult.accountNumber) {
      const errorMsg = (accountResult as any)?.error || 'Failed to reserve virtual account on Monnify. Your wallet was not debited.';
      return NextResponse.json(
        { success: false, error: errorMsg },
        { status: 400 }
      );
    }

    // 7. Debit user's portal wallet according to role tier (Admin ₦100, Agent ₦150, Operator ₦200)
    const debitResult = userRow
      ? await deductUserWallet(effectiveUserId, costToCharge, targetEmail)
      : { success: true, new_balance: Math.max(0, currentBalance - costToCharge) };

    if (!debitResult.success) {
      return NextResponse.json(
        {
          success: false,
          error: debitResult.error || 'Failed to debit wallet balance. Please fund your wallet.',
        },
        { status: 402 }
      );
    }

    const officialAccountName = accountResult.accountName || verifiedCitizenName.toUpperCase();
    const finalAccount = {
      ...accountResult,
      accountName: officialAccountName,
      citizenName: verifiedCitizenName || targetName,
      nin: cleanNin,
      photo: verifiedPhoto,
    };

    // 8. Record activation & ₦100 charge audit in verification_history
    if (userRow && !isLocalDevSession) {
      try {
        const auditPayload = {
          photo: verifiedPhoto || '',
          citizenName: verifiedCitizenName || targetName,
          accountNumber: accountResult.accountNumber,
          bankName: accountResult.bankName,
          accountName: officialAccountName,
          nin: cleanNin,
        };
        await supabase.from('verification_history').insert({
          user_id: effectiveUserId,
          user_email: targetEmail,
          service_type: 'nin_account',
          query_value: cleanNin,
          first_name: cleanFirst,
          amount_charged: costToCharge,
          success: true,
          status: 'success',
          reference: accountResult.accountReference,
          photo_data: verifiedPhoto || null,
          reply: JSON.stringify(auditPayload),
          created_at: new Date().toISOString(),
        });
      } catch (vhErr) {
        console.warn('Verification history log notice:', vhErr);
      }

      // 9. Mark user as NIN verified in Supabase Auth metadata (never store large base64 photos in JWT metadata!)
      try {
        await supabase.auth.admin.updateUserById(effectiveUserId, {
          user_metadata: {
            nin: cleanNin,
            nin_verified: true,
            nin_citizen_name: verifiedCitizenName || officialAccountName,
            nin_photo: null,
            photo: null,
            monnify_account_number: accountResult.accountNumber,
            monnify_bank_name: accountResult.bankName,
            monnify_account_reference: accountResult.accountReference,
            monnify_account_name: officialAccountName,
            kyc_status: 'verified',
          },
        });
      } catch {}
    }

    return NextResponse.json({
      success: true,
      message: `NIN verified successfully! ₦${costToCharge.toLocaleString()} fee deducted and dedicated virtual account activated.`,
      new_balance: debitResult.new_balance,
      data: finalAccount,
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message || 'Server error' }, { status: 500 });
  }
}