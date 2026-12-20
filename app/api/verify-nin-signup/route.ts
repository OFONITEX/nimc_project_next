// [GUARDRAIL: verification_status_api] — Locked by guardrails.manifest.json. Run `npm run guardrails:open -- verification_status_api` before editing.
import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseServer } from '@/lib/supabase/server';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const { nin, firstname, surname, phoneNumber } = body;

    const cleanNin = String(nin || '').replace(/\D/g, '').trim();

    if (!cleanNin || cleanNin.length !== 11) {
      return NextResponse.json(
        {
          success: false,
          verified: false,
          error: 'Please enter a valid 11-digit National Identity Number (NIN).',
        },
        { status: 400 }
      );
    }

    const supabase = getSupabaseServer();

    // 1. Check if this NIN is already registered with an existing account
    try {
      const { data: usersList } = await supabase.auth.admin.listUsers({ page: 1, perPage: 1000 });
      const duplicateUser = usersList?.users?.find(
        (u) => u.user_metadata?.nin && String(u.user_metadata.nin).trim() === cleanNin
      );

      if (duplicateUser) {
        return NextResponse.json(
          {
            success: false,
            verified: false,
            error: 'This NIN is already registered to an existing account. Please log in or use your assigned NIN.',
          },
          { status: 400 }
        );
      }
    } catch (checkErr) {
      console.warn('NIN uniqueness check notice:', checkErr);
    }

    // 2. Query the NIMC / AgeVerify Identity Verification Gateway
    const ageApiKey = process.env.AGE_VERIFY_API_KEY || '';
    let gatewaySuccess = false;
    let gatewayCitizenData: any = null;
    let gatewayErrorMsg = '';

    const endpoints = [
      'https://ageverify.com.ng/api/v1/verify.php',
      'https://ageverify.com.ng/api/v1/nin_phone_verify.php',
    ];

    for (const endpoint of endpoints) {
      try {
        const ageRes = await fetch(endpoint, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${ageApiKey}`,
            'x-api-key': ageApiKey,
          },
          body: JSON.stringify({
            api_key: ageApiKey,
            nin: cleanNin,
            number: cleanNin,
            phone: phoneNumber,
            slip_type: 'standard',
          }),
        });

        const ageData = await ageRes.json().catch(() => null);

        if (
          ageRes.ok &&
          (ageData?.success === true ||
            ageData?.status === true ||
            ageData?.status === 'success' ||
            (ageData?.data && !ageData?.error))
        ) {
          gatewaySuccess = true;
          gatewayCitizenData = ageData.data || ageData;
          break;
        } else if (ageData) {
          gatewayErrorMsg = ageData.message || ageData.error || 'NIN not found in NIMC records';
        }
      } catch (err: any) {
        gatewayErrorMsg = err?.message || 'Gateway connection error';
      }
    }

    // Fallback attempt via live production proxy (myninverify.com/api/verify)
    if (!gatewaySuccess) {
      try {
        const proxyRes = await fetch('https://myninverify.com/api/verify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            nin: cleanNin,
            verification_type: 'nin',
            slip_type: 'standard',
          }),
        });
        const proxyData = await proxyRes.json().catch(() => null);
        if (
          proxyRes.ok &&
          (proxyData?.success === true ||
            proxyData?.status === true ||
            (proxyData?.data && !proxyData?.error))
        ) {
          gatewaySuccess = true;
          gatewayCitizenData = proxyData.data || proxyData;
        }
      } catch {}
    }

    // 3. Return Verification Outcome
    if (gatewaySuccess && gatewayCitizenData) {
      const citizenFirstName = gatewayCitizenData.firstname || gatewayCitizenData.first_name || firstname || '';
      const citizenLastName =
        gatewayCitizenData.surname || gatewayCitizenData.lastname || gatewayCitizenData.last_name || surname || '';
      const citizenFullName = `${citizenFirstName} ${citizenLastName}`.trim();

      return NextResponse.json({
        success: true,
        verified: true,
        message: 'NIN verified successfully with NIMC database',
        nin: cleanNin,
        citizenName: citizenFullName,
        citizen: {
          firstname: citizenFirstName,
          surname: citizenLastName,
          gender: gatewayCitizenData.gender || '',
          dob: gatewayCitizenData.dob || gatewayCitizenData.date_of_birth || '',
          photo: gatewayCitizenData.photo || '',
        },
      });
    }

    // If verification was explicitly rejected or not found by NIMC gateway
    const cleanError =
      gatewayErrorMsg && !gatewayErrorMsg.toLowerCase().includes('apikey')
        ? gatewayErrorMsg
        : 'The provided National Identity Number could not be verified in the NIMC database. Please ensure you entered a valid 11-digit NIN.';

    return NextResponse.json(
      {
        success: false,
        verified: false,
        error: cleanError,
      },
      { status: 400 }
    );
  } catch (err: unknown) {
    const errorMsg = err instanceof Error ? err.message : 'Internal server error verifying NIN';
    return NextResponse.json(
      {
        success: false,
        verified: false,
        error: errorMsg,
      },
      { status: 500 }
    );
  }
}

