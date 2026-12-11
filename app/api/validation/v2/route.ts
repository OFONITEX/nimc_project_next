import { NextRequest, NextResponse } from 'next/server';
import { getAuthenticatedUser, getDevAdminToken, getSupabaseServer } from '@/lib/supabase/server';
import { deductUserWallet, resolveOrProvisionUserRecord } from '@/lib/supabase/wallet';
import { formatValidationTypeLabel } from '@/lib/validationReport';
import { sanitizeGatewayError } from '@/lib/validationServer';

function normalizeV2ValidationType(rawType: string): string {
  const str = String(rawType || '').trim();
  const lower = str.toLowerCase();
  if (lower.includes('photo')) return 'Photography error';
  if (lower.includes('sim')) return 'SIM validation';
  if (lower.includes('mod')) return 'Mod validation';
  if (lower.includes('bank')) return 'Bank validation';
  const allowed = ['No record found', 'Photography error', 'Mod validation', 'SIM validation', 'Bank validation'];
  return allowed.find((a) => a.toLowerCase() === lower) || 'No record found';
}

export async function POST(request: NextRequest) {
  try {
    let authUser = await getAuthenticatedUser(request);
    if (!authUser && process.env.NODE_ENV === 'development') {
      const devToken = await getDevAdminToken();
      if (devToken) {
        authUser = await getAuthenticatedUser(request, devToken);
      }
    }

    if (!authUser?.email) {
      return NextResponse.json(
        { success: false, error: 'Unauthorized access. Valid session login token is required.' },
        { status: 401 }
      );
    }

    const body = await request.json().catch(() => ({}));
    const rawType = String(body.validation_type || body.type || 'No record found');
    const validationType = normalizeV2ValidationType(rawType);
    const displayType = formatValidationTypeLabel(rawType);

    const rawList: string[] = Array.isArray(body.nins)
      ? body.nins
      : typeof body.nins === 'string'
        ? body.nins.split(/[\n,;\s]+/)
        : typeof body.nin === 'string'
          ? body.nin.split(/[\n,;\s]+/)
          : Array.isArray(body.nin)
            ? body.nin
            : [];

    const validNins = Array.from(
      new Set(rawList.map((n) => String(n || '').replace(/\D/g, '').trim()).filter((n) => /^\d{11}$/.test(n)))
    );

    if (validNins.length === 0) {
      return NextResponse.json(
        { success: false, error: 'A valid 11-digit NIN is required for validation V2.' },
        { status: 400 }
      );
    }
    if (validNins.length > 20) {
      return NextResponse.json(
        { success: false, error: `Maximum 20 NINs allowed per request (provided ${validNins.length}).` },
        { status: 400 }
      );
    }

    const userRow = await resolveOrProvisionUserRecord(authUser.id, authUser.email, authUser);
    if (!userRow) {
      return NextResponse.json({ success: false, error: 'User account profile not found.' }, { status: 400 });
    }

    const normalizedEmail = authUser.email.toLowerCase().trim();
    const effectiveRole = String(userRow.role || authUser.role || '').toLowerCase().trim();
    const isAdmin = normalizedEmail === 'brinoekanem@gmail.com' || effectiveRole === 'admin';
    const isAgent = !isAdmin && effectiveRole === 'agent';
    const ratePerNin = isAdmin ? 750 : isAgent ? 1000 : 1500;
    const totalCost = ratePerNin * validNins.length;
    const currentBal = parseFloat(String(userRow.wallet_balance || '0'));

    if (currentBal < totalCost) {
      return NextResponse.json(
        { success: false, error: `Insufficient wallet balance (₦${currentBal.toFixed(2)}). Validating requires ₦${totalCost.toFixed(2)}.` },
        { status: 200 }
      );
    }

    const ageApiKey = (process.env.AGE_VERIFY_API_KEY || '').trim();
    const valResp = await fetch('https://ageverify.com.ng/api/v1/nin_validation_v2.php', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': ageApiKey,
        Authorization: `Bearer ${ageApiKey}`,
      },
      body: JSON.stringify({
        api_key: ageApiKey,
        nins: validNins,
        nin: validNins[0] || validNins.join(','),
        validation_type: validationType,
        type: validationType,
      }),
    });

    const rawText = await valResp.text();
    let valResult: any = {};
    try {
      valResult = JSON.parse(rawText);
    } catch {
      valResult = {};
    }

    const isAccepted =
      valResp.ok &&
      (valResult.status === true || valResult.status === 'success' || valResult.success === true || (valResult.data && typeof valResult.data === 'object')) &&
      valResult.status !== 'failed' &&
      valResult.status !== 'error';

    if (!isAccepted) {
      return NextResponse.json(
        {
          success: false,
          error: sanitizeGatewayError(valResult.message || valResult.error || 'Validation gateway rejected submission. Your wallet was NOT debited.'),
        },
        { status: 200 }
      );
    }

    const debitRes = await deductUserWallet(userRow.id, totalCost, normalizedEmail);
    const newBalance = debitRes?.success && debitRes.new_balance !== undefined ? debitRes.new_balance : currentBal - totalCost;
    const batchId = valResult.batch_id || valResult.data?.batch_id || valResult.reference || valResult.data?.reference || 'VAL2_' + Date.now();

    const supabase = getSupabaseServer();
    await supabase.from('verification_history').insert({
      user_id: userRow.id,
      user_email: normalizedEmail,
      service_type: 'validation_v2',
      query_value: validNins.length === 1 ? validNins[0] : validNins.join(', '),
      amount_charged: totalCost,
      success: true,
      status: 'pending',
      reference: batchId,
      reply: `Validation request submitted | Reason: ${displayType}`,
      created_at: new Date().toISOString(),
    });

    return NextResponse.json({
      success: true,
      reference: batchId,
      batch_id: batchId,
      nin: validNins[0],
      total_submitted: validNins.length,
      nins: validNins,
      rate_per_nin: ratePerNin,
      total_debited: totalCost,
      new_balance: newBalance,
      message:
        validNins.length === 1
          ? `Validation V2 request for NIN ${validNins[0]} submitted successfully! Reference: ${batchId}.`
          : `Validation V2 batch of ${validNins.length} NINs submitted successfully.`,
      data: valResult.data || valResult,
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: 'Validation V2 API error: ' + err.message },
      { status: 500 }
    );
  }
}
