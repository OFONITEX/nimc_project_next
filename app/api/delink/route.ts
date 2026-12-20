import { NextRequest, NextResponse } from 'next/server';
import { getAuthenticatedUser, getDevAdminToken, getSupabaseServer } from '@/lib/supabase/server';
import { deductUserWallet, refundUserWallet, resolveOrProvisionUserRecord } from '@/lib/supabase/wallet';

export const dynamic = 'force-dynamic';

const DELINK_PRICE = 6000;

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
      .eq('service_type', 'self_service_delink')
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
      delink_details: detailsByRef.get(String(r.reference || '')) || null,
    }));

    return NextResponse.json(
      { success: true, rows: enriched },
      { headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' } }
    );
  } catch (err: any) {
    return NextResponse.json(
      { success: false, rows: [], error: err?.message || 'Failed loading Self Service Delink history' },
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
    const targetEmail = String(body.email || '').trim();

    if (!/^\d{11}$/.test(rawNin)) {
      return NextResponse.json(
        { success: false, error: 'NIN must be exactly 11 numeric digits (0-9).' },
        { status: 400 }
      );
    }
    if (!/^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(targetEmail)) {
      return NextResponse.json(
        { success: false, error: 'Please enter a valid email address with @ (e.g. name@gmail.com or name@yahoo.com).' },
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
    const currentBalance =
      typeof userRow.wallet_balance === 'number'
        ? userRow.wallet_balance
        : parseFloat(String(userRow.wallet_balance || '0')) || 0;

    if (currentBalance < DELINK_PRICE) {
      return NextResponse.json(
        {
          success: false,
          error: `Insufficient wallet balance (₦${currentBalance.toLocaleString()}). Self Service Delink requires ₦${DELINK_PRICE.toLocaleString()}.`,
        },
        { status: 402 }
      );
    }

    const debitRes = await deductUserWallet(userRow.id, DELINK_PRICE, normalizedEmail);
    if (!debitRes.success) {
      return NextResponse.json(
        { success: false, error: debitRes.error || 'Wallet debit failed' },
        { status: 400 }
      );
    }
    const newBalance =
      typeof debitRes.new_balance === 'number'
        ? debitRes.new_balance
        : Math.max(0, currentBalance - DELINK_PRICE);

    const reference = `DELINK_${Date.now().toString(36).toUpperCase()}`;
    const detailsPayload = {
      nin: rawNin,
      email: targetEmail,
      modificationType: 'self_service_delink',
      modificationLabel: 'Self Service Delink',
    };
    const replyText = `Self Service Delink submitted for NIN ${rawNin} (Email: ${targetEmail}). Awaiting Admin processing.`;

    const supabase = getSupabaseServer();
    await supabase.from('verification_logs').insert({
      nin: rawNin,
      success: true,
      mock: false,
      error_message: reference,
      operator_id: userRow.id,
      nin_data: detailsPayload,
      created_at: new Date().toISOString(),
    });

    const { data: insertedRow, error: histErr } = await supabase
      .from('verification_history')
      .insert({
        user_id: userRow.id,
        user_email: normalizedEmail,
        service_type: 'self_service_delink',
        query_value: rawNin,
        amount_charged: DELINK_PRICE,
        success: false,
        status: 'pending',
        reference,
        reply: replyText,
        refunded: false,
        created_at: new Date().toISOString(),
      })
      .select('*')
      .maybeSingle();

    if (histErr) {
      await refundUserWallet(
        userRow.id,
        DELINK_PRICE,
        `Rollback on failed Self Service Delink save (${reference})`,
        normalizedEmail
      );
      return NextResponse.json(
        { success: false, error: histErr.message || 'Failed saving Self Service Delink request' },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      reference,
      status: 'pending',
      reply: replyText,
      amount_charged: DELINK_PRICE,
      new_balance: newBalance,
      record: insertedRow ? { ...insertedRow, delink_details: detailsPayload } : null,
    });
  } catch (err: any) {
    console.error('Self Service Delink Submit Error:', err);
    return NextResponse.json(
      { success: false, error: err?.message || 'Self Service Delink submission error' },
      { status: 500 }
    );
  }
}
