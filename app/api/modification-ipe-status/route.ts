// [GUARDRAIL: ipe_status_api] — Locked by guardrails.manifest.json. Run `npm run guardrails:open -- ipe_status_api` before editing.
import { NextRequest, NextResponse } from 'next/server';
import { getAuthenticatedUser, getSupabaseServer } from '@/lib/supabase/server';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const { tracking_id } = body;

    const cleanId = String(tracking_id || '')
      .replace(/[^A-Za-z0-9]/g, '')
      .trim()
      .toUpperCase();

    if (!cleanId) {
      return NextResponse.json(
        { success: false, error: 'Tracking ID is required.' },
        { status: 400 }
      );
    }

    if (cleanId.length !== 15) {
      return NextResponse.json(
        {
          success: false,
          error: `Tracking ID must be exactly 15 alphanumeric characters. Received: ${cleanId.length} character(s).`,
        },
        { status: 400 }
      );
    }

    // 1. Authenticate user
    const authUser = await getAuthenticatedUser(request);
    if (!authUser) {
      return NextResponse.json(
        { success: false, error: 'Unauthorized. Please sign in to check status.' },
        { status: 401 }
      );
    }

    // 2. Call Upstream Status API
    const ageApiKey = process.env.AGE_VERIFY_API_KEY || '';
    const targetEndpoint = 'https://ageverify.com.ng/api/v1/modification_ipe_status.php';

    let upstreamResJson: any = null;
    let rawText = '';
    try {
      const resp = await fetch(targetEndpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': ageApiKey,
          Authorization: `Bearer ${ageApiKey}`,
        },
        body: JSON.stringify({
          api_key: ageApiKey,
          tracking_id: cleanId,
        }),
      });

      rawText = await resp.text();
      try {
        upstreamResJson = JSON.parse(rawText);
      } catch {
        // Raw text response
      }
    } catch (netErr: any) {
      return NextResponse.json(
        {
          success: false,
          error: `Gateway connection error: ${netErr.message || 'Unable to reach status gateway.'}`,
        },
        { status: 502 }
      );
    }

    // 3. Update status in verification_history if record exists
    const supabase = getSupabaseServer();
    const liveStatus =
      upstreamResJson?.data?.status ||
      upstreamResJson?.status_text ||
      (upstreamResJson?.status === true ? 'Completed' : 'Pending');
    const liveMessage =
      upstreamResJson?.message ||
      upstreamResJson?.reply ||
      upstreamResJson?.data?.message ||
      'Modification IPE status checked successfully';

    const typeSuffix =
      upstreamResJson?.data?.type && !liveMessage.includes('[Type:')
        ? ` [Type: ${upstreamResJson.data.type}]`
        : '';

    try {
      await supabase
        .from('verification_history')
        .update({
          status: String(liveStatus).toLowerCase(),
          reply: `${liveMessage}${typeSuffix}`,
        })
        .eq('query_value', cleanId)
        .eq('service_type', 'modification_ipe');
    } catch (dbErr) {
      console.warn('Could not update status in verification_history:', dbErr);
    }

    return NextResponse.json({
      success: true,
      status: upstreamResJson?.status ?? true,
      message: liveMessage,
      data: upstreamResJson?.data || {
        tracking_id: cleanId,
        status: liveStatus,
      },
      upstream: upstreamResJson,
    });
  } catch (err: unknown) {
    const errorMsg = err instanceof Error ? err.message : 'Internal server error';
    return NextResponse.json({ success: false, error: errorMsg }, { status: 500 });
  }
}

