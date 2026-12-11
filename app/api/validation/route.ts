import { NextRequest, NextResponse } from 'next/server';
import { getAuthenticatedUser, getDevAdminToken, getSupabaseServer } from '@/lib/supabase/server';
import { deductUserWallet, resolveOrProvisionUserRecord } from '@/lib/supabase/wallet';
import { formatValidationTypeLabel } from '@/lib/validationReport';
import { sanitizeGatewayError } from '@/lib/validationServer';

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
    const cleanNin = String(body.nin || '').replace(/\D/g, '').trim();
    const rawType = String(body.validation_type || body.type || 'No record found').trim();

    if (!cleanNin || !/^\d{11}$/.test(cleanNin)) {
      return NextResponse.json(
        { success: false, error: 'Valid 11-digit NIN is required for validation.' },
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
    const cost = isAdmin ? 750 : isAgent ? 1000 : 1500;
    const currentBal = parseFloat(String(userRow.wallet_balance || '0'));

    if (currentBal < cost) {
      return NextResponse.json(
        { success: false, error: `Insufficient wallet balance (₦${currentBal.toFixed(2)}). This validation requires ₦${cost.toFixed(2)}.` },
        { status: 200 }
      );
    }

    const userDisplayType = formatValidationTypeLabel(rawType);
    const ageApiKey = (process.env.AGE_VERIFY_API_KEY || '').trim();
    if (!ageApiKey || ageApiKey.startsWith('YOUR_') || ageApiKey.length < 5) {
      const mockRef = 'VAL_DEMO_' + Date.now();
      return NextResponse.json({
        success: true,
        reference: mockRef,
        nin: cleanNin,
        validation_type: userDisplayType,
        status: 'pending',
        reply: 'Validation request submitted successfully (Demo Mode).',
        mock: true,
      });
    }

    const gatewayPayload = {
      nin: cleanNin,
      number: cleanNin,
      validation_type: 'No record found',
      type: 'No record found',
      service: 'No record found',
      service_type: 'No record found',
      notification_email: normalizedEmail || 'noreply@myninverify.com',
      suppress_email: true,
      email: normalizedEmail || 'noreply@myninverify.com',
    };

    const callGateway = () =>
      fetch('https://ageverify.com.ng/api/v1/nin_validation.php', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': ageApiKey,
          Authorization: `Bearer ${ageApiKey}`,
        },
        body: JSON.stringify(gatewayPayload),
      });

    let ageResult: any = null;
    let ageText = '';
    try {
      const resp = await callGateway();
      ageText = await resp.text();
      try {
        ageResult = JSON.parse(ageText);
      } catch {
        ageResult = null;
      }
      const respMsg = String(ageResult?.message || ageResult?.error || ageResult?.reply || ageText || '').toLowerCase();
      if (ageResult && !ageResult.status && respMsg.includes('timed out')) {
        await new Promise((r) => setTimeout(r, 1500));
        const retryResp = await callGateway();
        ageText = await retryResp.text();
        try {
          ageResult = JSON.parse(ageText);
        } catch {
          ageResult = null;
        }
      }
    } catch {
      return NextResponse.json(
        { success: false, error: 'Validation gateway connection error. Your wallet was NOT debited. Please retry.' },
        { status: 200 }
      );
    }

    if (!ageResult || !ageResult.status) {
      let errDetail =
        ageResult?.message ||
        ageResult?.reply ||
        ageResult?.error ||
        (ageText && !ageText.startsWith('<!') ? ageText : 'Validation request rejected by provider gateway.');
      if (String(errDetail).toLowerCase().includes('timed out')) {
        errDetail = 'NIMC Validation Gateway experienced a temporary upstream timeout. Your wallet was NOT debited. Please retry.';
      }
      return NextResponse.json({ success: false, error: sanitizeGatewayError(errDetail) }, { status: 200 });
    }

    const valData = ageResult.data || {};
    const finalRef = valData.reference || ageResult.reference || 'VAL_' + Date.now();
    const finalReply = valData.reply || ageResult.message || ageResult.reply || 'Validation request submitted successfully and queued for processing.';

    const debitRes = await deductUserWallet(userRow.id, cost, normalizedEmail);
    const newBal = debitRes?.success && debitRes.new_balance !== undefined ? debitRes.new_balance : currentBal - cost;

    const supabase = getSupabaseServer();
    await supabase.from('verification_history').insert({
      user_id: userRow.id,
      user_email: normalizedEmail,
      service_type: 'validation_' + userDisplayType.toLowerCase().replace(/ /g, '_'),
      query_value: cleanNin,
      amount_charged: cost,
      success: true,
      status: 'pending',
      reference: finalRef,
      reply: finalReply,
      created_at: new Date().toISOString(),
    });

    return NextResponse.json({
      success: true,
      reference: finalRef,
      nin: cleanNin,
      validation_type: userDisplayType,
      status: 'pending',
      reply: finalReply,
      amount_charged: cost,
      new_balance: newBal,
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: 'Validation API error: ' + err.message },
      { status: 500 }
    );
  }
}
