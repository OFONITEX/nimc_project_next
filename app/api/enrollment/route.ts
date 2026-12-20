import { NextRequest, NextResponse } from 'next/server';
import { getAuthenticatedUser, getDevAdminToken, getSupabaseServer } from '@/lib/supabase/server';
import { deductUserWallet, refundUserWallet, resolveOrProvisionUserRecord } from '@/lib/supabase/wallet';
import {
  formatDobDmy,
  isValid11DigitPhone,
  isValidAlphabetSingleName,
} from '@/lib/dataCorrectionConfig';
import {
  calculateAgeYears,
  getEnrollmentCategory,
  getEnrollmentCostBreakdown,
} from '@/lib/ninEnrollmentConfig';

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
      .ilike('service_type', 'nin_enrollment_%')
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
      enrollment_details: detailsByRef.get(String(r.reference || '')) || null,
    }));

    return NextResponse.json(
      { success: true, rows: enriched },
      { headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' } }
    );
  } catch (err: any) {
    return NextResponse.json(
      { success: false, rows: [], error: err?.message || 'Failed loading enrollment history' },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const authUser = await resolveCaller(request);
    if (!authUser || !authUser.email) {
      return NextResponse.json(
        { success: false, error: 'Unauthorized: Please sign in again.' },
        { status: 401 }
      );
    }

    const body = await request.json().catch(() => ({}));
    const rawCategory = String(body.categoryId || body.category || 'child').toLowerCase().trim();
    if (rawCategory !== 'child' && rawCategory !== 'adult') {
      return NextResponse.json(
        { success: false, error: 'Please select Child Enrollment or Adult Enrollment.' },
        { status: 400 }
      );
    }
    const categoryDef = getEnrollmentCategory(rawCategory);
    const hasPreviousNin = Boolean(body.hasPreviousNin);
    const previousNin = String(body.previousNin || '').replace(/\D/g, '').trim();
    const dateOfBirth = String(body.dateOfBirth || '').trim();
    const trackingId = String(body.trackingId || body.tracking_id || '').trim().toUpperCase();
    const passportPhoto = typeof body.passportPhoto === 'string' ? body.passportPhoto.trim() : '';

    const personal = body.personal && typeof body.personal === 'object' ? body.personal : {};
    const father = body.father && typeof body.father === 'object' ? body.father : {};
    const mother = body.mother && typeof body.mother === 'object' ? body.mother : {};

    // Date of Birth & Age Eligibility Validation
    const ageYears = calculateAgeYears(dateOfBirth);
    if (ageYears === null) {
      return NextResponse.json(
        { success: false, error: 'Please enter a valid Date of Birth in dd/mm/yyyy format.' },
        { status: 400 }
      );
    }
    if (categoryDef.id === 'child' && ageYears >= 16) {
      return NextResponse.json(
        {
          success: false,
          error: `Applicant is ${ageYears} years old. Please select Adult Enrollment (16 years & above).`,
        },
        { status: 400 }
      );
    }
    if (categoryDef.id === 'adult' && ageYears < 16) {
      return NextResponse.json(
        {
          success: false,
          error: `Applicant is ${ageYears} years old. Please select Child Enrollment (below 16 years).`,
        },
        { status: 400 }
      );
    }

    if (hasPreviousNin && previousNin && !/^\d{11}$/.test(previousNin)) {
      return NextResponse.json(
        { success: false, error: 'Previous NIN must be exactly 11 numeric digits if provided.' },
        { status: 400 }
      );
    }

    // Personal Data validation (matches Date of Birth correction exactly)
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
    if (!String(personal.town || '').trim() || !String(personal.state || '').trim() || !String(personal.lga || '').trim() || !String(personal.address || '').trim() || !String(personal.stateOfOrigin || '').trim() || !String(personal.lgaOfOrigin || '').trim()) {
      return NextResponse.json(
        { success: false, error: 'Please complete all Personal Data address, Town, State/FCT, and L.G.A fields.' },
        { status: 400 }
      );
    }
    if (!isValid11DigitPhone(String(personal.phoneNumber || ''))) {
      return NextResponse.json(
        { success: false, error: 'Applicant Phone Number must be exactly 11 numeric digits (0-9).' },
        { status: 400 }
      );
    }

    // Father validation
    if (!isValidAlphabetSingleName(String(father.firstName || '')) || !isValidAlphabetSingleName(String(father.surname || ''))) {
      return NextResponse.json(
        { success: false, error: "Father's First Name and Surname must contain only alphabets (A-Z)." },
        { status: 400 }
      );
    }
    if (!String(father.town || '').trim() || !String(father.state || '').trim() || !String(father.lga || '').trim()) {
      return NextResponse.json(
        { success: false, error: "Please complete Father's Town, State/FCT, and L.G.A." },
        { status: 400 }
      );
    }

    // Mother validation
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
    if (!String(mother.town || '').trim() || !String(mother.state || '').trim()) {
      return NextResponse.json(
        { success: false, error: "Please enter Mother's Town and select Mother's State/FCT." },
        { status: 400 }
      );
    }

    if (passportPhoto && passportPhoto.length > 3_500_000) {
      return NextResponse.json(
        { success: false, error: 'Passport photograph is too large (max 2 MB).' },
        { status: 400 }
      );
    }

    const userRow = await resolveOrProvisionUserRecord(authUser.id, authUser.email, authUser);
    if (!userRow) {
      return NextResponse.json({ success: false, error: 'User wallet record not found' }, { status: 404 });
    }

    const normalizedEmail = String(authUser.email || '').toLowerCase().trim();
    const { baseFee, ipeFee, total: totalCost } = getEnrollmentCostBreakdown(categoryDef.id, hasPreviousNin);
    const currentBalance =
      typeof userRow.wallet_balance === 'number'
        ? userRow.wallet_balance
        : parseFloat(String(userRow.wallet_balance || '0')) || 0;

    if (currentBalance < totalCost) {
      return NextResponse.json(
        {
          success: false,
          error: `Insufficient wallet balance (₦${currentBalance.toLocaleString()}). ${categoryDef.title}${hasPreviousNin ? ' + IPE Clearance' : ''} requires ₦${totalCost.toLocaleString()}.`,
        },
        { status: 402 }
      );
    }

    const reference = `ENRL_${categoryDef.id.toUpperCase()}_${Date.now().toString(36).toUpperCase()}`;
    const debitRes = await deductUserWallet(userRow.id, totalCost, normalizedEmail);
    if (!debitRes.success) {
      return NextResponse.json(
        { success: false, error: debitRes.error || 'Wallet debit failed' },
        { status: 400 }
      );
    }
    const newBalance =
      typeof debitRes.new_balance === 'number'
        ? debitRes.new_balance
        : Math.max(0, currentBalance - totalCost);

    const payloadToStore = {
      categoryId: categoryDef.id,
      categoryTitle: categoryDef.title,
      dateOfBirth,
      dateOfBirthFormatted: formatDobDmy(dateOfBirth),
      ageYears,
      hasPreviousNin,
      previousNin: hasPreviousNin && previousNin ? previousNin : undefined,
      trackingId: trackingId || undefined,
      baseFee,
      ipeFee,
      totalFee: totalCost,
      personal: {
        surname: String(personal.surname || '').trim().toUpperCase(),
        firstName: String(personal.firstName || '').trim().toUpperCase(),
        middleName: String(personal.middleName || '').trim().toUpperCase() || undefined,
        town: String(personal.town || '').trim(),
        state: String(personal.state || '').trim(),
        lga: String(personal.lga || '').trim(),
        address: String(personal.address || '').trim(),
        stateOfOrigin: String(personal.stateOfOrigin || '').trim(),
        lgaOfOrigin: String(personal.lgaOfOrigin || '').trim(),
        phoneNumber: String(personal.phoneNumber || '').replace(/\D/g, '').slice(0, 11),
      },
      father: {
        firstName: String(father.firstName || '').trim().toUpperCase(),
        surname: String(father.surname || '').trim().toUpperCase(),
        town: String(father.town || '').trim(),
        state: String(father.state || '').trim(),
        lga: String(father.lga || '').trim(),
      },
      mother: {
        firstName: String(mother.firstName || '').trim().toUpperCase(),
        surname: String(mother.surname || '').trim().toUpperCase(),
        middleName: String(mother.middleName || '').trim().toUpperCase() || undefined,
        town: String(mother.town || '').trim(),
        state: String(mother.state || '').trim(),
      },
    };

    const queryValue = (hasPreviousNin && previousNin) || trackingId || reference;
    const initialReply = `${categoryDef.title} submitted${hasPreviousNin ? ' (includes ₦3,000 IPE Clearance)' : ''} | DOB: ${payloadToStore.dateOfBirthFormatted}. Awaiting Admin processing.`;

    const supabase = getSupabaseServer();
    await supabase.from('verification_logs').insert({
      nin: previousNin || trackingId || 'NEW_ENROLLMENT',
      success: true,
      mock: false,
      error_message: reference,
      operator_id: userRow.id,
      nin_data: payloadToStore,
      created_at: new Date().toISOString(),
    });

    const { data: insertedRow, error: histErr } = await supabase
      .from('verification_history')
      .insert({
        user_id: userRow.id,
        user_email: normalizedEmail,
        service_type: categoryDef.serviceType,
        query_value: queryValue,
        first_name: payloadToStore.personal.firstName,
        middle_name: payloadToStore.personal.middleName || null,
        last_name: payloadToStore.personal.surname,
        amount_charged: totalCost,
        success: false,
        status: 'pending',
        reference,
        reply: initialReply,
        refunded: false,
        photo_data: passportPhoto && passportPhoto.startsWith('data:image/') ? passportPhoto : null,
        created_at: new Date().toISOString(),
      })
      .select('*')
      .maybeSingle();

    if (histErr) {
      await refundUserWallet(
        userRow.id,
        totalCost,
        `Rollback on failed ${categoryDef.title} save (${reference})`,
        normalizedEmail
      ).catch(() => {});
      return NextResponse.json(
        { success: false, error: histErr.message || 'Failed saving enrollment request' },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      reference,
      status: 'pending',
      reply: initialReply,
      base_fee: baseFee,
      ipe_fee: ipeFee,
      amount_charged: totalCost,
      new_balance: newBalance,
      record: insertedRow ? { ...insertedRow, enrollment_details: payloadToStore } : null,
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || 'NIN enrollment submission error' },
      { status: 500 }
    );
  }
}
