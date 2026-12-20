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
      .ilike('service_type', 'jamb_%')
      .order('created_at', { ascending: false })
      .range(offset, offset + pageSize - 1);

    if (statusFilter && statusFilter !== 'all') {
      if (statusFilter === 'completed' || statusFilter === 'cleared') {
        query = query.in('status', ['completed', 'cleared']);
      } else if (statusFilter === 'failed' || statusFilter === 'rejected') {
        query = query.in('status', ['failed', 'rejected']);
      } else {
        query = query.eq('status', statusFilter);
      }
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
      jamb_details: detailsByRef.get(String(r.reference || '')) || null,
    }));

    return NextResponse.json(
      { success: true, rows: enriched, total: count ?? enriched.length, page, pageSize },
      { headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' } }
    );
  } catch (err: any) {
    return NextResponse.json(
      { success: false, rows: [], error: err?.message || 'Admin JAMB load failed' },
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
    const deliverableData = typeof body.deliverableData === 'string' ? body.deliverableData.trim() : '';
    const deliverableName = String(body.deliverableName || '').trim();
    const deliverableUrl = String(body.deliverableUrl || '').trim();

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
      .ilike('service_type', 'jamb_%')
      .maybeSingle();

    if (fetchErr || !existing) {
      return NextResponse.json({ success: false, error: 'JAMB record not found' }, { status: 404 });
    }

    const existingStatus = String(existing.status || 'pending').toLowerCase().trim();
    const isAlreadyFinalized =
      Boolean(existing.refunded) ||
      ['completed', 'cleared', 'refunded', 'failed', 'rejected'].includes(existingStatus);
    if (isAlreadyFinalized) {
      return NextResponse.json(
        {
          success: false,
          alreadyFinalized: true,
          error: `This request is already ${existingStatus === 'completed' || existingStatus === 'cleared' ? 'cleared' : existingStatus} and cannot be modified again.`,
        },
        { status: 409 }
      );
    }

    let nextStatus = action;
    let nextReply = adminReply || existing.reply || '';
    let refundInfo: { amount: number; new_balance?: number } | null = null;
    const updatePayload: Record<string, any> = {};

    if (action === 'processing') {
      nextReply = adminReply || 'Your JAMB request is currently being processed by Admin.';
    } else if (action === 'completed') {
      updatePayload.success = true;
      nextReply = adminReply || 'JAMB service completed successfully.';
      if (deliverableUrl) {
        updatePayload.download_url = deliverableUrl;
      }

      if ((deliverableData || deliverableUrl) && existing.reference) {
        const { data: logRow } = await supabase
          .from('verification_logs')
          .select('id, nin_data')
          .eq('error_message', existing.reference)
          .maybeSingle();

        const deliverableObj = {
          dataUrl: deliverableData || deliverableUrl,
          fileName: deliverableName || `${existing.reference}.pdf`,
          uploadedAt: new Date().toISOString(),
        };

        if (logRow) {
          const prevData = logRow.nin_data && typeof logRow.nin_data === 'object' ? logRow.nin_data : {};
          await supabase
            .from('verification_logs')
            .update({ nin_data: { ...prevData, deliverable: deliverableObj } })
            .eq('id', logRow.id);
        } else {
          await supabase.from('verification_logs').insert({
            nin: existing.query_value || existing.reference,
            success: true,
            mock: false,
            error_message: existing.reference,
            operator_id: existing.user_id,
            nin_data: { deliverable: deliverableObj },
            created_at: new Date().toISOString(),
          });
        }
      }
    } else if (action === 'rejected') {
      updatePayload.success = false;
      const baseReason = adminReply || 'JAMB request could not be processed.';
      const amt = Number(existing.amount_charged || 0);
      if (!existing.refunded && amt > 0) {
        if (!existing.user_id && !existing.user_email) {
          return NextResponse.json(
            { success: false, error: 'Customer account missing for automatic wallet refund.' },
            { status: 400 }
          );
        }
        const refRes = await refundUserWallet(
          existing.user_id || existing.user_email || '',
          amt,
          `JAMB Service Refund (${existing.reference || existing.query_value})`,
          existing.user_email
        );
        if (!refRes.success) {
          return NextResponse.json(
            { success: false, error: refRes.error || 'Automatic wallet refund failed.' },
            { status: 500 }
          );
        }
        nextStatus = 'refunded';
        updatePayload.refunded = true;
        updatePayload.refunded_at = new Date().toISOString();
        updatePayload.refund_reason = baseReason;
        nextReply = `${baseReason} (₦${amt.toLocaleString()} automatically refunded to wallet.)`;
        refundInfo = { amount: amt, new_balance: refRes.new_balance };
      } else {
        nextStatus = existing.refunded ? 'refunded' : 'failed';
        nextReply = baseReason;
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
      { success: false, error: err?.message || 'Admin JAMB update failed' },
      { status: 500 }
    );
  }
}
