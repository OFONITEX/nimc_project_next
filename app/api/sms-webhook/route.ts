import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseServer } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';

/**
 * Delivery Report Webhook for BulkSMS Nigeria API v2 callback_url.
 * Updates verification_history status strictly (no emails sent).
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const rawRef = String(
      body.customer_reference || body.reference || body.data?.customer_reference || ''
    ).trim();
    const rawStatus = String(body.status || body.data?.status || '').toLowerCase().trim();

    if (!rawRef || !rawRef.startsWith('SMS_')) {
      return NextResponse.json({ ok: true, ignored: true });
    }

    const baseRef = rawRef.replace(/_C\d+$/, '');
    let mappedStatus: string | null = null;
    if (rawStatus.includes('deliver')) mappedStatus = 'delivered';
    else if (rawStatus.includes('fail') || rawStatus.includes('reject') || rawStatus.includes('undeliver')) {
      mappedStatus = 'failed';
    } else if (rawStatus.includes('pend') || rawStatus.includes('queue')) {
      mappedStatus = 'pending';
    }

    if (!mappedStatus) {
      return NextResponse.json({ ok: true, ignored: true });
    }

    const supabase = getSupabaseServer();
    await supabase
      .from('verification_history')
      .update({
        status: mappedStatus,
        success: mappedStatus === 'delivered',
      })
      .eq('reference', baseRef)
      .eq('service_type', 'bulk_sms');

    return NextResponse.json({ ok: true, reference: baseRef, status: mappedStatus });
  } catch (err: any) {
    return NextResponse.json({ ok: false, error: err?.message || 'Webhook error' }, { status: 500 });
  }
}
