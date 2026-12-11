import { NextRequest, NextResponse } from 'next/server';
import { getAuthenticatedUser, getDevAdminToken, getSupabaseServer } from '@/lib/supabase/server';
import { refundUserWallet } from '@/lib/supabase/wallet';

export const dynamic = 'force-dynamic';

async function resolveAdminCaller(request: NextRequest) {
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
  if (!authUser) return null;
  const email = (authUser.email || '').toLowerCase().trim();
  const isAdmin = email === 'brinoekanem@gmail.com' || authUser.role === 'admin';
  return isAdmin ? authUser : null;
}

export async function GET(request: NextRequest) {
  try {
    const admin = await resolveAdminCaller(request);
    if (!admin) {
      return NextResponse.json({ success: false, error: 'Forbidden: Admin access required.' }, { status: 403 });
    }

    const { searchParams } = new URL(request.url);
    const statusFilter = (searchParams.get('status') || '').toLowerCase().trim();
    const page = Math.max(1, parseInt(searchParams.get('page') || '1', 10) || 1);
    const pageSize = Math.min(50, Math.max(10, parseInt(searchParams.get('limit') || '25', 10) || 25));
    const offset = (page - 1) * pageSize;

    const supabase = getSupabaseServer();
    let query = supabase
      .from('verification_history')
      .select('*', { count: 'exact' })
      .or('service_type.ilike.data_correction%,service_type.eq.self_service_delink')
      .order('created_at', { ascending: false })
      .range(offset, offset + pageSize - 1);

    if (statusFilter && statusFilter !== 'all') {
      query = query.eq('status', statusFilter);
    }

    const { data, count, error } = await query;
    if (error) {
      return NextResponse.json({ success: false, rows: [], error: error.message }, { status: 500 });
    }

    const rows = data || [];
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
      {
        success: true,
        rows: enriched,
        total: count ?? enriched.length,
        page,
        pageSize,
      },
      { headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' } }
    );
  } catch (err: any) {
    return NextResponse.json(
      { success: false, rows: [], error: err?.message || 'Admin corrections load failed' },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const admin = await resolveAdminCaller(request);
    if (!admin) {
      return NextResponse.json({ success: false, error: 'Forbidden: Admin access required.' }, { status: 403 });
    }

    const body = await request.json().catch(() => ({}));
    const recordId = String(body.id || '').trim();
    const action = String(body.action || '').toLowerCase().trim();
    const adminReply = String(body.reply || '').trim();

    if (!recordId || !['processing', 'completed', 'rejected'].includes(action)) {
      return NextResponse.json(
        { success: false, error: 'Valid record id and action (processing | completed | rejected) required.' },
        { status: 400 }
      );
    }

    const supabase = getSupabaseServer();
    const { data: existing, error: fetchErr } = await supabase
      .from('verification_history')
      .select('*')
      .eq('id', recordId)
      .or('service_type.ilike.data_correction%,service_type.eq.self_service_delink')
      .maybeSingle();

    if (fetchErr || !existing) {
      return NextResponse.json({ success: false, error: 'Correction record not found' }, { status: 404 });
    }

    let nextStatus = action;
    let nextReply = adminReply || existing.reply || '';
    let refundInfo: { amount: number; new_balance?: number } | null = null;
    const updatePayload: Record<string, any> = {};

    if (action === 'processing') {
      nextReply = adminReply || 'Your data correction request is currently being processed by Admin.';
    } else if (action === 'completed') {
      updatePayload.success = true;
      nextReply = adminReply || 'NIN Data Correction completed successfully.';
    } else if (action === 'rejected') {
      updatePayload.success = false;
      nextReply = adminReply || 'Data correction request could not be processed.';
      const amt = Number(existing.amount_charged || 0);
      if (!existing.refunded && amt > 0 && existing.user_id) {
        const refRes = await refundUserWallet(
          existing.user_id,
          amt,
          `Data Correction Refund (${existing.reference || existing.query_value})`,
          existing.user_email
        );
        if (refRes.success) {
          nextStatus = 'refunded';
          updatePayload.refunded = true;
          updatePayload.refunded_at = new Date().toISOString();
          updatePayload.refund_reason = nextReply;
          refundInfo = { amount: amt, new_balance: refRes.new_balance };
        }
      } else if (existing.refunded) {
        nextStatus = 'refunded';
      }
    }

    updatePayload.status = nextStatus;
    updatePayload.reply = nextReply;

    const { data: updated, error: updErr } = await supabase
      .from('verification_history')
      .update(updatePayload)
      .eq('id', recordId)
      .select('*')
      .maybeSingle();

    if (updErr) {
      return NextResponse.json({ success: false, error: updErr.message }, { status: 500 });
    }

    return NextResponse.json({
      success: true,
      record: updated,
      refund: refundInfo,
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || 'Admin update failed' },
      { status: 500 }
    );
  }
}
