import { NextRequest, NextResponse } from 'next/server';
import { getAuthenticatedUser } from '@/lib/supabase/server';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const authHeader = request.headers.get('Authorization') || request.headers.get('authorization') || '';
    const authUser = await getAuthenticatedUser(request, authHeader);

    const { amount, customerEmail, customerName } = body;
    const activeEmail = (authUser && authUser.email) ? authUser.email : (customerEmail || '').trim();

    if (!activeEmail) {
      return NextResponse.json(
        { success: false, error: 'Please log in to your account to initiate funding.' },
        { status: 401 }
      );
    }

    const numAmount = Number(amount);
    if (!numAmount || numAmount < 100) {
      return NextResponse.json(
        { success: false, error: 'Minimum funding amount is ₦100.' },
        { status: 400 }
      );
    }

    const apiKey = (process.env.MONNIFY_API_KEY || '').trim();
    const contractCode = (process.env.MONNIFY_CONTRACT_CODE || '').trim();

    if (!apiKey || !contractCode) {
      return NextResponse.json(
        { success: false, error: 'Monnify payment configuration is missing.' },
        { status: 500 }
      );
    }

    const txRef = 'MNF_' + Date.now() + '_' + Math.floor(Math.random() * 10000);
    const cleanName = (customerName || authUser?.full_name || activeEmail.split('@')[0] || 'Customer').trim();

    // 1. Initialize on Monnify Web SDK API
    const initRes = await fetch('https://sdk.monnify.com/app/transaction/init', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Origin': request.nextUrl.origin || 'http://localhost:3000',
        'Referer': request.nextUrl.origin || 'http://localhost:3000/',
      },
      body: JSON.stringify({
        amount: numAmount,
        currency: 'NGN',
        reference: txRef,
        customerName: cleanName,
        customerFullName: cleanName,
        customerEmail: activeEmail.toLowerCase().trim(),
        apiKey: apiKey,
        contractCode: contractCode,
        paymentDescription: 'Wallet Deposit on myninverify.com',
        paymentMethods: ['ACCOUNT_TRANSFER', 'CARD'],
      }),
      signal: AbortSignal.timeout(6000),
    });

    const initData = await initRes.json().catch(() => ({}));
    const sdkTxRef = initData?.data?.paymentData?.transactionReference;
    const colChannel = initData?.data?.configData?.collectionChannel || 'WEB_SDK';

    if (!sdkTxRef) {
      return NextResponse.json(
        { success: false, error: 'Could not initialize bank transfer session on Monnify. Please try again.' },
        { status: 502 }
      );
    }

    // 2. Generate dynamic transfer bank account
    const transferRes = await fetch('https://api.monnify.com/api/v1/sdk/bank-transfer/init-payment', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Origin': 'https://sdk.monnify.com',
        'Referer': 'https://sdk.monnify.com/',
      },
      body: JSON.stringify({
        collectionChannel: colChannel,
        apiKey: apiKey,
        transactionReference: sdkTxRef,
      }),
      signal: AbortSignal.timeout(6000),
    });

    const transferData = await transferRes.json().catch(() => ({}));
    const respBody = transferData?.responseBody;

    if (!transferRes.ok || !transferData?.requestSuccessful || !respBody?.accountNumber) {
      return NextResponse.json(
        { success: false, error: transferData?.responseMessage || 'Bank transfer account could not be generated. Please try again.' },
        { status: 502 }
      );
    }

    return NextResponse.json({
      success: true,
      accountNumber: respBody.accountNumber,
      accountName: respBody.accountName || 'Monnify Checkout',
      bankName: respBody.bankName || 'Moniepoint Microfinance Bank',
      bankCode: respBody.bankCode || '50515',
      amount: numAmount,
      totalPayable: respBody.totalPayable || numAmount,
      fee: respBody.fee || 0,
      paymentReference: txRef,
      transactionReference: sdkTxRef,
      expiresOn: respBody.expiresOn,
      accountDurationSeconds: respBody.accountDurationSeconds || 1800,
      customerEmail: activeEmail,
    });
  } catch (err: any) {
    console.error('Monnify transfer account error:', err);
    return NextResponse.json(
      { success: false, error: err.message || 'Server error generating transfer account.' },
      { status: 500 }
    );
  }
}

