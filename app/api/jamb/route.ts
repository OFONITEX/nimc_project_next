import { NextRequest, NextResponse } from 'next/server';
import { getAuthenticatedUser, getDevAdminToken, getSupabaseServer } from '@/lib/supabase/server';
import { deductUserWallet, refundUserWallet, resolveOrProvisionUserRecord } from '@/lib/supabase/wallet';
import {
  getJambPriceForRole,
  getJambService,
  isValid11DigitPhone,
  isValidAlphabetFullName,
  isValidJambProfileOrReg,
} from '@/lib/jambServicesConfig';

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
      .ilike('service_type', 'jamb_%')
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
      jamb_details: detailsByRef.get(String(r.reference || '')) || null,
    }));

    return NextResponse.json(
      { success: true, rows: enriched },
      { headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' } }
    );
  } catch (err: any) {
    return NextResponse.json(
      { success: false, rows: [], error: err?.message || 'Failed loading JAMB requests' },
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
    const rawServiceId = String(body.serviceId || body.service_id || 'result_slip').toLowerCase().trim();
    if (rawServiceId === 'profile_code') {
      return NextResponse.json(
        { success: false, error: 'JAMB Profile Code service is no longer available.' },
        { status: 400 }
      );
    }
    const serviceDef = getJambService(rawServiceId);
    const fullName = String(body.fullName || body.full_name || '').trim().toUpperCase();
    const profileOrRegNo = String(body.profileOrRegNo || body.profile_or_reg_no || '')
      .replace(/\s+/g, '')
      .trim()
      .toUpperCase();
    const jambYear = String(body.jambYear || body.jamb_year || '').trim();
    const cleanNin = String(body.nin || '').replace(/\D/g, '').trim();
    const cleanPhone = String(body.phoneNumber || body.phone_number || '').replace(/\D/g, '').trim();
    const firstChoiceInstitution = String(body.firstChoiceInstitution || '').trim();
    const firstChoiceCourse = String(body.firstChoiceCourse || '').trim();
    const secondChoiceInstitution = String(body.secondChoiceInstitution || '').trim();
    const secondChoiceCourse = String(body.secondChoiceCourse || '').trim();
    const examType = String(body.examType || '').trim();
    const sittingType = String(body.sittingType || '').trim();
    const examNumber = String(body.examNumber || '').trim().toUpperCase();
    const examYear = String(body.examYear || '').trim();
    const olevelFileData = typeof body.olevelFileData === 'string' ? body.olevelFileData.trim() : '';
    const olevelFileName = String(body.olevelFileName || '').trim();

    if (!isValidAlphabetFullName(fullName)) {
      return NextResponse.json(
        { success: false, error: 'Full Name is required and must contain only alphabets (A-Z).' },
        { status: 400 }
      );
    }
    if (!/^\d{4}$/.test(jambYear)) {
      return NextResponse.json({ success: false, error: 'Please select a valid JAMB Year.' }, { status: 400 });
    }

    if (!isValidJambProfileOrReg(profileOrRegNo)) {
      return NextResponse.json(
        {
          success: false,
          error: 'Please enter a valid 8 to 20 character Profile Code or JAMB Registration Number.',
        },
        { status: 400 }
      );
    }

    if (serviceDef.id === 'course_institution') {
      if (!firstChoiceInstitution || !firstChoiceCourse) {
        return NextResponse.json(
          { success: false, error: '1st Choice Institution and 1st Choice Course are required.' },
          { status: 400 }
        );
      }
      if (!isValid11DigitPhone(cleanPhone)) {
        return NextResponse.json(
          { success: false, error: 'Candidate Phone Number must be exactly 11 numeric digits (0-9).' },
          { status: 400 }
        );
      }
    }

    if (serviceDef.id === 'olevel_upload' && (!examNumber || !examYear)) {
      return NextResponse.json(
        { success: false, error: "Exam Number and Exam Year are required for O'Level Upload." },
        { status: 400 }
      );
    }

    if (olevelFileData && olevelFileData.length > 4_000_000) {
      return NextResponse.json(
        { success: false, error: "O'Level attachment is too large. Please upload a smaller file." },
        { status: 400 }
      );
    }

    const userRow = await resolveOrProvisionUserRecord(authUser.id, authUser.email, authUser);
    if (!userRow) {
      return NextResponse.json({ success: false, error: 'User wallet record not found' }, { status: 404 });
    }

    const normalizedEmail = String(authUser.email || '').toLowerCase().trim();
    const cost = getJambPriceForRole(serviceDef, userRow.role || authUser.role, normalizedEmail);
    const currentBalance =
      typeof userRow.wallet_balance === 'number'
        ? userRow.wallet_balance
        : parseFloat(String(userRow.wallet_balance || '0')) || 0;

    if (cost > 0 && currentBalance < cost) {
      return NextResponse.json(
        {
          success: false,
          error: `Insufficient wallet balance (₦${currentBalance.toLocaleString()}). ${serviceDef.title} requires ₦${cost.toLocaleString()}.`,
        },
        { status: 402 }
      );
    }

    const reference = `JAMB_${serviceDef.id.toUpperCase()}_${Date.now().toString(36).toUpperCase()}`;
    const queryIdentifier = profileOrRegNo;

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

    const payloadToStore = {
      serviceId: serviceDef.id,
      serviceTitle: serviceDef.title,
      fullName,
      profileOrRegNo,
      nin: cleanNin || undefined,
      phoneNumber: cleanPhone || undefined,
      jambYear,
      firstChoiceInstitution: firstChoiceInstitution || undefined,
      firstChoiceCourse: firstChoiceCourse || undefined,
      secondChoiceInstitution: secondChoiceInstitution || undefined,
      secondChoiceCourse: secondChoiceCourse || undefined,
      examType: serviceDef.id === 'olevel_upload' ? examType : undefined,
      sittingType: serviceDef.id === 'olevel_upload' ? sittingType : undefined,
      examNumber: examNumber || undefined,
      examYear: examYear || undefined,
      olevelFileName: olevelFileName || undefined,
      olevelFileData: olevelFileData || undefined,
    };

    const initialReply = `${serviceDef.title} submitted (${queryIdentifier} | Year: ${jambYear}). Awaiting Admin processing.`;

    const supabase = getSupabaseServer();
    await supabase.from('verification_logs').insert({
      nin: queryIdentifier,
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
        service_type: serviceDef.serviceType,
        query_value: queryIdentifier,
        first_name: fullName,
        middle_name: null,
        last_name: null,
        amount_charged: cost,
        success: false,
        status: 'pending',
        reference,
        reply: initialReply,
        refunded: false,
        photo_data: olevelFileData && olevelFileData.startsWith('data:image/') ? olevelFileData : null,
        created_at: new Date().toISOString(),
      })
      .select('*')
      .maybeSingle();

    if (histErr) {
      if (cost > 0) {
        await refundUserWallet(
          userRow.id,
          cost,
          `Rollback on failed ${serviceDef.title} save (${reference})`,
          normalizedEmail
        ).catch(() => {});
      }
      return NextResponse.json(
        { success: false, error: histErr.message || 'Failed saving JAMB request' },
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
      record: insertedRow ? { ...insertedRow, jamb_details: payloadToStore } : null,
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || 'JAMB service submission error' },
      { status: 500 }
    );
  }
}
