import { NextRequest, NextResponse } from 'next/server';
import { getAuthenticatedUser, getDevAdminToken, getSupabaseServer } from '@/lib/supabase/server';
import { deductUserWallet, refundUserWallet, resolveOrProvisionUserRecord } from '@/lib/supabase/wallet';
import {
  DataCorrectionFormPayload,
  getCorrectionPriceForRole,
  getCorrectionSession,
  isValid11DigitPhone,
  isValidAlphabetFullName,
  isValidAlphabetSingleName,
  isValidStrictEmail,
  usesQuickCorrectionFields,
} from '@/lib/dataCorrectionConfig';

export const dynamic = 'force-dynamic';

async function resolveCaller(request: NextRequest) {
  let authUser = await getAuthenticatedUser(request);
  if (!authUser && process.env.NODE_ENV === 'development') {
    const hasAuthHeader = !!(
      request.headers.get('authorization') || request.headers.get('Authorization')
    );
    if (!hasAuthHeader) {
      const devToken = await getDevAdminToken();
      if (devToken) authUser = await getAuthenticatedUser(request, devToken);
      if (!authUser) {
        const freshToken = await getDevAdminToken(true);
        if (freshToken) authUser = await getAuthenticatedUser(request, freshToken);
      }
    }
  }
  return authUser;
}

export async function GET(request: NextRequest) {
  try {
    const authUser = await resolveCaller(request);
    if (!authUser) {
      return NextResponse.json({ success: true, rows: [] });
    }

    const supabase = getSupabaseServer();
    const userEmail = (authUser.email || '').toLowerCase().trim();

    let query = supabase
      .from('verification_history')
      .select('*')
      .ilike('service_type', 'data_correction%')
      .order('created_at', { ascending: false })
      .limit(50);

    if (authUser.id && userEmail) {
      query = query.or(`user_id.eq.${authUser.id},user_email.ilike.${userEmail}`);
    } else if (authUser.id) {
      query = query.eq('user_id', authUser.id);
    } else if (userEmail) {
      query = query.ilike('user_email', userEmail);
    }

    const { data, error } = await query;
    if (error) {
      return NextResponse.json({ success: false, rows: [], error: error.message }, { status: 200 });
    }

    const rows = (data || []).filter(
      (r: any) =>
        (authUser.id && r.user_id === authUser.id) ||
        (userEmail && String(r.user_email || '').toLowerCase().trim() === userEmail)
    );

    // Join structured template details stored in verification_logs.nin_data
    const refs = rows.map((r: any) => String(r.reference || '').trim()).filter(Boolean);
    const detailsByRef = new Map<string, any>();
    if (refs.length > 0) {
      const { data: logRows } = await supabase
        .from('verification_logs')
        .select('error_message, nin_data')
        .in('error_message', refs);
      for (const l of logRows || []) {
        if (l.error_message && l.nin_data) {
          detailsByRef.set(String(l.error_message), l.nin_data);
        }
      }
    }

    const enriched = rows.map((r: any) => ({
      ...r,
      correction_details: detailsByRef.get(String(r.reference || '')) || null,
    }));

    return NextResponse.json(
      { success: true, rows: enriched },
      { headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' } }
    );
  } catch (err: any) {
    return NextResponse.json(
      { success: false, rows: [], error: err?.message || 'Failed loading correction history' },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const authUser = await resolveCaller(request);
    if (!authUser) {
      return NextResponse.json(
        { success: false, error: 'Unauthorized: Please sign in again.' },
        { status: 401 }
      );
    }

    const body = await request.json().catch(() => ({}));
    const rawNin = String(body.nin || '').replace(/\D/g, '').trim();
    if (!/^\d{11}$/.test(rawNin)) {
      return NextResponse.json(
        { success: false, error: 'NIN must be exactly 11 numeric digits (0-9).' },
        { status: 400 }
      );
    }

    const sessionDef = getCorrectionSession(body.modificationType || body.modification_type);
    const correction = body.correction && typeof body.correction === 'object' ? body.correction : {};
    const personal = body.personal && typeof body.personal === 'object' ? body.personal : {};
    const father = body.father && typeof body.father === 'object' ? body.father : {};
    const mother = body.mother && typeof body.mother === 'object' ? body.mother : {};
    const trackingId = String(body.trackingId || body.tracking_id || '').trim();
    const passportPhoto = typeof body.passportPhoto === 'string' ? body.passportPhoto.trim() : '';

    const isQuickMode = usesQuickCorrectionFields(sessionDef.id);

    if (!isQuickMode) {
      if (!isValidAlphabetSingleName(String(personal.surname || '')) || !isValidAlphabetSingleName(String(personal.firstName || ''))) {
        return NextResponse.json(
          { success: false, error: 'Applicant Surname and First Name are required and must contain only alphabets (A-Z).' },
          { status: 400 }
        );
      }
      if (String(personal.middleName || '').trim() && !isValidAlphabetSingleName(String(personal.middleName || ''))) {
        return NextResponse.json(
          { success: false, error: 'Applicant Middle Name must contain only alphabets (A-Z).' },
          { status: 400 }
        );
      }
      if (!isValid11DigitPhone(String(personal.phoneNumber || ''))) {
        return NextResponse.json(
          { success: false, error: 'Applicant Phone Number must be exactly 11 numeric digits (0-9).' },
          { status: 400 }
        );
      }
      if (!String(personal.state || '').trim() || !String(personal.lga || '').trim() || !String(personal.stateOfOrigin || '').trim() || !String(personal.lgaOfOrigin || '').trim()) {
        return NextResponse.json(
          { success: false, error: 'Please select State/FCT and L.G.A for Personal Data and Origin.' },
          { status: 400 }
        );
      }
      if (!isValidAlphabetSingleName(String(father.firstName || '')) || !isValidAlphabetSingleName(String(father.surname || ''))) {
        return NextResponse.json(
          { success: false, error: "Father's First Name and Surname must contain only alphabets (A-Z)." },
          { status: 400 }
        );
      }
      if (!isValidAlphabetSingleName(String(mother.firstName || '')) || !isValidAlphabetSingleName(String(mother.surname || ''))) {
        return NextResponse.json(
          { success: false, error: "Mother's First Name and Surname must contain only alphabets (A-Z)." },
          { status: 400 }
        );
      }
      if (String(mother.middleName || '').trim() && !isValidAlphabetSingleName(String(mother.middleName || ''))) {
        return NextResponse.json(
          { success: false, error: "Mother's Middle Name must contain only alphabets (A-Z)." },
          { status: 400 }
        );
      }
    }

    // Validate type-specific target fields
    if (sessionDef.id === 'dob_under_5' || sessionDef.id === 'dob_above_5') {
      if (!correction.oldDob || !correction.newDob) {
        return NextResponse.json(
          { success: false, error: 'Both Old DOB and New DOB are required.' },
          { status: 400 }
        );
      }
      if (sessionDef.id === 'dob_above_5') {
        const oldYear = new Date(correction.oldDob).getFullYear();
        const newYear = new Date(correction.newDob).getFullYear();
        if (!Number.isNaN(oldYear) && !Number.isNaN(newYear)) {
          const diffDays =
            Math.abs(new Date(correction.newDob).getTime() - new Date(correction.oldDob).getTime()) /
            (1000 * 60 * 60 * 24 * 365.25);
          if (diffDays <= 5) {
            return NextResponse.json(
              {
                success: false,
                error:
                  'For DOB differences of 5 years or less, please select standard Date of Birth Correction.',
              },
              { status: 400 }
            );
          }
        }
      }
    } else if (isQuickMode) {
      const newEmail = String(correction.newEmail || '').trim();
      const emailPassword = String(correction.emailPassword || '');

      if (sessionDef.id === 'name' && !isValidAlphabetFullName(String(correction.newName || ''))) {
        return NextResponse.json(
          { success: false, error: 'New Name must contain only alphabets (A-Z).' },
          { status: 400 }
        );
      }
      if (sessionDef.id === 'phone' && !isValid11DigitPhone(String(correction.newPhone || ''))) {
        return NextResponse.json(
          { success: false, error: 'New Phone Number must be exactly 11 numeric digits (0-9).' },
          { status: 400 }
        );
      }
      if (sessionDef.id === 'address' && !String(correction.newAddress || '').trim()) {
        return NextResponse.json(
          { success: false, error: 'New Address is required.' },
          { status: 400 }
        );
      }
      if (!isValidStrictEmail(newEmail)) {
        return NextResponse.json(
          { success: false, error: 'A valid email address with @ (e.g. @gmail.com or @yahoo.com) is required.' },
          { status: 400 }
        );
      }
      if (!emailPassword.trim()) {
        return NextResponse.json(
          { success: false, error: 'Email Password is required.' },
          { status: 400 }
        );
      }
    } else if (sessionDef.id === 'lga_origin') {
      if (
        !String(correction.newStateOfOrigin || '').trim() ||
        !String(correction.newLgaOfOrigin || '').trim()
      ) {
        return NextResponse.json(
          {
            success: false,
            error: 'New State of Origin and New L.G.A of Origin are required.',
          },
          { status: 400 }
        );
      }
    }

    if (passportPhoto && passportPhoto.length > 600_000) {
      return NextResponse.json(
        { success: false, error: 'Passport photograph payload is too large after compression. Please choose an image under 2 MB.' },
        { status: 400 }
      );
    }

    const userRow = await resolveOrProvisionUserRecord(authUser.id, authUser.email, authUser);
    if (!userRow) {
      return NextResponse.json(
        { success: false, error: 'User wallet record not found' },
        { status: 404 }
      );
    }

    const normalizedEmail = String(authUser.email || '').toLowerCase().trim();
    const cost = getCorrectionPriceForRole(
      sessionDef,
      userRow.role || authUser.role,
      normalizedEmail
    );

    const currentBalance =
      typeof userRow.wallet_balance === 'number'
        ? userRow.wallet_balance
        : parseFloat(String(userRow.wallet_balance || '0')) || 0;

    if (cost > 0 && currentBalance < cost) {
      return NextResponse.json(
        {
          success: false,
          error: `Insufficient wallet balance (₦${currentBalance.toLocaleString()}). ${sessionDef.label} requires ₦${cost.toLocaleString()}.`,
        },
        { status: 402 }
      );
    }

    const reference = `CORR_${sessionDef.id.toUpperCase()}_${Date.now().toString(36).toUpperCase()}`;
    const payloadToStore: DataCorrectionFormPayload = isQuickMode
      ? {
          nin: rawNin,
          modificationType: sessionDef.id,
          modificationLabel: sessionDef.label,
          correction: {
            newName: String(correction.newName || '').trim() || undefined,
            newPhone: String(correction.newPhone || '').trim() || undefined,
            newAddress: String(correction.newAddress || '').trim() || undefined,
            newEmail: String(correction.newEmail || '').trim(),
            emailPassword: String(correction.emailPassword || ''),
          },
        }
      : {
          nin: rawNin,
          modificationType: sessionDef.id,
          modificationLabel: sessionDef.label,
          correction,
          personal: {
            surname: String(personal.surname || '').trim(),
            firstName: String(personal.firstName || '').trim(),
            middleName: String(personal.middleName || '').trim(),
            town: String(personal.town || '').trim(),
            state: String(personal.state || '').trim(),
            lga: String(personal.lga || '').trim(),
            address: String(personal.address || '').trim(),
            stateOfOrigin: String(personal.stateOfOrigin || '').trim(),
            lgaOfOrigin: String(personal.lgaOfOrigin || '').trim(),
            phoneNumber: String(personal.phoneNumber || '').trim(),
          },
          father: {
            firstName: String(father.firstName || '').trim(),
            surname: String(father.surname || '').trim(),
            town: String(father.town || '').trim(),
            state: String(father.state || '').trim(),
            lga: String(father.lga || '').trim(),
          },
          mother: {
            firstName: String(mother.firstName || '').trim(),
            surname: String(mother.surname || '').trim(),
            middleName: String(mother.middleName || '').trim(),
            town: String(mother.town || '').trim(),
            state: String(mother.state || '').trim(),
          },
          trackingId,
        };

    const supabase = getSupabaseServer();

    let newBalance = currentBalance;
    if (cost > 0) {
      const debitRes = await deductUserWallet(userRow.id, cost, normalizedEmail);
      if (!debitRes.success) {
        return NextResponse.json(
          { success: false, error: debitRes.error || 'Wallet debit failed' },
          { status: 400 }
        );
      }
      newBalance =
        typeof debitRes.new_balance === 'number'
          ? debitRes.new_balance
          : Math.max(0, currentBalance - cost);
    }

    const changeSnippet =
      sessionDef.id === 'dob_under_5' || sessionDef.id === 'dob_above_5'
        ? `DOB: ${correction.oldDob || '—'} → ${correction.newDob || '—'}`
        : sessionDef.id === 'name'
          ? `New Name: ${correction.newName || '—'} | Email: ${correction.newEmail || '—'}`
          : sessionDef.id === 'phone'
            ? `New Phone: ${correction.newPhone || '—'} | Email: ${correction.newEmail || '—'}`
            : sessionDef.id === 'address'
              ? `New Address: ${correction.newAddress || '—'} | Email: ${correction.newEmail || '—'}`
              : `Origin: ${correction.newStateOfOrigin || '—'} / ${correction.newLgaOfOrigin || '—'}`;

    const initialReply = `${sessionDef.label} submitted (${changeSnippet}). Awaiting Admin processing.`;

    // Store structured JSON template in verification_logs.nin_data keyed by reference
    const { error: logErr } = await supabase.from('verification_logs').insert({
      nin: rawNin,
      success: true,
      mock: false,
      error_message: reference,
      operator_id: userRow.id,
      nin_data: payloadToStore,
      created_at: new Date().toISOString(),
    });

    if (logErr) {
      console.error('[Data Correction] verification_logs insert error:', logErr.message);
    }

    const { data: insertedRow, error: histErr } = await supabase
      .from('verification_history')
      .insert({
        user_id: userRow.id,
        user_email: normalizedEmail,
        service_type: sessionDef.serviceType,
        query_value: rawNin,
        first_name: isQuickMode
          ? String(correction.newName || '').trim() || null
          : payloadToStore.personal?.firstName || null,
        middle_name: isQuickMode ? null : payloadToStore.personal?.middleName || null,
        last_name: isQuickMode ? null : payloadToStore.personal?.surname || null,
        date_of_birth: correction.newDob || null,
        amount_charged: cost,
        success: false,
        status: 'pending',
        reference,
        reply: initialReply,
        refunded: false,
        photo_data: passportPhoto || null,
        created_at: new Date().toISOString(),
      })
      .select('*')
      .maybeSingle();

    if (histErr) {
      if (cost > 0) {
        await refundUserWallet(
          userRow.id,
          cost,
          `Rollback on failed ${sessionDef.label} save (${reference})`,
          normalizedEmail
        );
      }
      return NextResponse.json(
        { success: false, error: histErr.message || 'Failed saving data correction request' },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      reference,
      status: 'pending',
      reply: initialReply,
      amount_charged: cost,
      new_balance: newBalance,
      record: insertedRow ? { ...insertedRow, correction_details: payloadToStore } : null,
    });
  } catch (err: any) {
    console.error('Data Correction Submit Error:', err);
    return NextResponse.json(
      { success: false, error: err?.message || 'Data correction submission error' },
      { status: 500 }
    );
  }
}
