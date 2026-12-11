import crypto from 'crypto';
import { getSupabaseServer } from '@/lib/supabase/server';

export interface ReserveAccountParams {
  userId: string;
  customerEmail: string;
  customerName?: string;
  customerFirstName?: string;
  nin?: string;
}

export interface VirtualAccountResult {
  accountNumber: string;
  bankName: string;
  accountName: string;
  accountReference: string;
  kycStatus: string;
}

/**
 * Checks whether real Monnify merchant API credentials are configured in .env.local
 */
export function hasRealMonnifyConfig(): boolean {
  const apiKey = (process.env.MONNIFY_API_KEY || '').trim();
  const secretKey = (process.env.MONNIFY_SECRET_KEY || '').trim();
  const contractCode = (process.env.MONNIFY_CONTRACT_CODE || '').trim();
  return (
    apiKey.length > 5 &&
    !apiKey.includes('MK_PROD_...') &&
    !apiKey.includes('MK_TEST_SAF3T9T8Y8') &&
    secretKey.length > 5 &&
    contractCode.length >= 8 &&
    contractCode !== '1234567890'
  );
}

/**
 * Calls Monnify's live Reserved Accounts API to issue a genuine, NIBSS-registered
 * virtual bank account (Moniepoint MFB / Wema Bank).
 */
async function callMonnifyReservedAccountApi(
  params: ReserveAccountParams
): Promise<VirtualAccountResult | null> {
  const apiKey = (process.env.MONNIFY_API_KEY || '').trim();
  const secretKey = (process.env.MONNIFY_SECRET_KEY || '').trim();
  const contractCode = (process.env.MONNIFY_CONTRACT_CODE || '').trim();
  const isSandbox = (process.env.MONNIFY_ENV || '').toLowerCase() === 'sandbox';
  const baseUrl = isSandbox ? 'https://sandbox.monnify.com' : 'https://api.monnify.com';

  try {
    // 1. Authenticate with Monnify
    const basicToken = Buffer.from(`${apiKey}:${secretKey}`).toString('base64');
    const authRes = await fetch(`${baseUrl}/api/v1/auth/login`, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${basicToken}`,
        'Content-Type': 'application/json',
      },
    });
    const authData = await authRes.json().catch(() => null);
    const accessToken = authData?.responseBody?.accessToken;
    if (!accessToken) {
      const errMsg = authData?.responseMessage || `Monnify authentication failed (HTTP ${authRes.status})`;
      console.warn('Monnify Auth error:', errMsg);
      return { error: errMsg } as any;
    }

    // 2. Unique reservation reference and clean customer naming
    // Note: Monnify automatically prepends the registered merchant prefix (e.g. "OFONITECH SOLUTIONZ-")
    // to reserved accounts, so sending the user's verified first name avoids wasting characters on static text.
    const accountRef = `MNV_${params.userId.replace(/-/g, '').slice(0, 14).toUpperCase()}`;
    const cleanNin = String(params.nin || '').replace(/\D/g, '').trim();
    const rawFirst = (
      params.customerFirstName ||
      params.customerName?.split(' ')[0] ||
      params.customerEmail.split('@')[0] ||
      'CUSTOMER'
    ).replace(/[^a-zA-Z]/g, '').toUpperCase().trim() || 'CUSTOMER';
    const cleanCustomerName = (params.customerName || rawFirst).trim();

    // 3. Request reserved accounts
    const reserveRes = await fetch(`${baseUrl}/api/v2/bank-transfer/reserved-accounts`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        accountReference: accountRef,
        accountName: `${rawFirst} MYNINVERIFY`,
        currencyCode: 'NGN',
        contractCode: contractCode,
        customerEmail: params.customerEmail,
        customerName: cleanCustomerName,
        nin: cleanNin || undefined,
        getAllAvailableBanks: true,
      }),
    });

    const reserveData = await reserveRes.json();
    if (reserveData?.requestSuccessful && reserveData?.responseBody?.accounts?.length) {
      const accounts = reserveData.responseBody.accounts;
      // Prefer Moniepoint if returned, otherwise take first bank (Wema/Sterling)
      const moniepoint = accounts.find((a: any) =>
        (a.bankName || '').toLowerCase().includes('moniepoint')
      );
      const chosen = moniepoint || accounts[0];
      let officialAccountName = String(
        reserveData.responseBody.accountName || chosen.accountName || rawFirst
      ).trim();

      // Monnify POST often omits the merchant prefix ("OFONITECH SOLUTIONZ-") on accounts[0].accountName;
      // query the GET endpoint to obtain the exact NIBSS/NIP name displayed by bank apps.
      if (!officialAccountName.includes('-')) {
        try {
          const queryRes = await fetch(
            `${baseUrl}/api/v2/bank-transfer/reserved-accounts/${encodeURIComponent(accountRef)}`,
            { headers: { Authorization: `Bearer ${accessToken}` } }
          );
          const queryData = await queryRes.json().catch(() => null);
          const fullAcctName = queryData?.responseBody?.accountName;
          if (fullAcctName && String(fullAcctName).trim()) {
            officialAccountName = String(fullAcctName).trim();
          }
        } catch {}
      }

      return {
        accountNumber: chosen.accountNumber,
        bankName: chosen.bankName || 'Moniepoint',
        accountName: officialAccountName,
        accountReference: accountRef,
        kycStatus: 'verified',
      };
    } else if (
      !reserveData?.requestSuccessful &&
      /same reference|already exist|duplicate/i.test(reserveData?.responseMessage || '')
    ) {
      // If reference already exists on Monnify, fetch the existing account details
      const queryRes = await fetch(`${baseUrl}/api/v2/bank-transfer/reserved-accounts/${encodeURIComponent(accountRef)}`, {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      const queryData = await queryRes.json();
      if (queryData?.requestSuccessful && queryData?.responseBody?.accounts?.length) {
        const accounts = queryData.responseBody.accounts;
        const moniepoint = accounts.find((a: any) =>
          (a.bankName || '').toLowerCase().includes('moniepoint')
        );
        const chosen = moniepoint || accounts[0];
        const officialAccountName = String(
          queryData.responseBody.accountName || chosen.accountName || rawFirst
        ).trim();
        return {
          accountNumber: chosen.accountNumber,
          bankName: chosen.bankName || 'Moniepoint',
          accountName: officialAccountName,
          accountReference: accountRef,
          kycStatus: 'verified',
        };
      }
    } else {
      const errMsg = reserveData?.responseMessage || 'Failed to reserve virtual account on Monnify';
      console.warn('Monnify Reserved Account API notice:', errMsg);
      return { error: errMsg } as any;
    }
  } catch (err: any) {
    console.warn('Monnify Reserved Account API call exception:', err);
    return { error: err?.message || 'Gateway connection error' } as any;
  }

  return null;
}

/**
 * Derives a Moniepoint virtual account number for a user.
 * The account number is the last 10 digits of the customer's NIN (since account numbers are always 10 digits).
 */
export function getDeterministicVirtualAccount(
  userId: string,
  email: string,
  nin?: string
): { accountNumber: string; bankName: string } {
  const cleanNin = String(nin || '').replace(/\D/g, '').trim();
  if (cleanNin.length >= 10) {
    return {
      accountNumber: cleanNin.slice(-10),
      bankName: 'Moniepoint',
    };
  }

  const seed = `MNV_MONIEPOINT_VIRTUAL_${String(userId).toLowerCase().trim()}_${String(email).toLowerCase().trim()}`;
  const hash = crypto.createHash('sha256').update(seed).digest('hex');
  const numVal = BigInt('0x' + hash.slice(0, 14));
  const nineDigits = ((numVal % BigInt(900000000)) + BigInt(100000000)).toString();
  // Standard 10-digit virtual account:
  const accountNumber = `80${nineDigits.slice(0, 8)}`;
  return {
    accountNumber,
    bankName: 'Moniepoint',
  };
}

/**
 * Queries Monnify directly for an existing reserved account by accountReference
 * and returns the official NIBSS/NIP accountName registered on the bank network.
 */
export async function fetchMonnifyReservedAccount(
  accountReference: string
): Promise<VirtualAccountResult | null> {
  if (!accountReference || !hasRealMonnifyConfig()) return null;

  const apiKey = (process.env.MONNIFY_API_KEY || '').trim();
  const secretKey = (process.env.MONNIFY_SECRET_KEY || '').trim();
  const isSandbox = (process.env.MONNIFY_ENV || '').toLowerCase() === 'sandbox';
  const baseUrl = isSandbox ? 'https://sandbox.monnify.com' : 'https://api.monnify.com';

  try {
    const basicToken = Buffer.from(`${apiKey}:${secretKey}`).toString('base64');
    const authRes = await fetch(`${baseUrl}/api/v1/auth/login`, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${basicToken}`,
        'Content-Type': 'application/json',
      },
    });
    const authData = await authRes.json().catch(() => null);
    const accessToken = authData?.responseBody?.accessToken;
    if (!accessToken) return null;

    const queryRes = await fetch(
      `${baseUrl}/api/v2/bank-transfer/reserved-accounts/${encodeURIComponent(accountReference)}`,
      { headers: { Authorization: `Bearer ${accessToken}` } }
    );
    const queryData = await queryRes.json().catch(() => null);
    if (!queryData?.requestSuccessful || !queryData?.responseBody?.accounts?.length) {
      return null;
    }

    const accounts = queryData.responseBody.accounts;
    const moniepoint = accounts.find((a: any) =>
      (a.bankName || '').toLowerCase().includes('moniepoint')
    );
    const chosen = moniepoint || accounts[0];
    const officialAccountName = String(
      queryData.responseBody.accountName || chosen.accountName || ''
    ).trim();

    if (!chosen?.accountNumber || !officialAccountName) return null;

    return {
      accountNumber: chosen.accountNumber,
      bankName: chosen.bankName || 'Moniepoint',
      accountName: officialAccountName,
      accountReference: queryData.responseBody.accountReference || accountReference,
      kycStatus: 'verified',
    };
  } catch (err) {
    console.warn('Monnify reserved account sync notice:', err);
    return null;
  }
}

/**
 * Automatically creates and links a dedicated virtual account for a user.
 * Triggered on NIN verification, on signup, and dynamically upon dashboard view.
 */
export async function reserveVirtualAccountForUser({
  userId,
  customerEmail,
  customerName,
  customerFirstName,
  nin,
}: ReserveAccountParams): Promise<VirtualAccountResult | null> {
  if (!userId || !customerEmail) {
    return null;
  }

  const cleanNin = String(nin || '').replace(/\D/g, '').trim();
  const supabase = getSupabaseServer();
  const rawName = (customerName || customerEmail.split('@')[0] || 'CUSTOMER').toUpperCase().trim();

  // 1. If real Monnify credentials are present, call live Monnify Reserved Accounts API
  if (hasRealMonnifyConfig()) {
    const liveResult = await callMonnifyReservedAccountApi({
      userId,
      customerEmail,
      customerName: rawName,
      customerFirstName: customerFirstName,
      nin: cleanNin,
    });

    if (liveResult?.accountNumber) {
      // Persist in user_metadata & public.users table
      try {
        await supabase.auth.admin.updateUserById(userId, {
          user_metadata: {
            monnify_account_number: liveResult.accountNumber,
            monnify_bank_name: liveResult.bankName,
            monnify_account_reference: liveResult.accountReference,
            monnify_account_name: liveResult.accountName,
            kyc_status: 'verified',
          },
        });
      } catch (e) {
        console.warn('user_metadata live account update notice:', e);
      }

      try {
        await supabase
          .from('users')
          .update({
            monnify_account_number: liveResult.accountNumber,
            monnify_bank_name: liveResult.bankName,
            monnify_account_reference: liveResult.accountReference,
            kyc_status: 'verified',
          })
          .eq('id', userId);
      } catch {}

      return liveResult;
    } else if (liveResult && (liveResult as any).error) {
      return liveResult;
    }
  }

  // 2. Check if user already has an active, authentic virtual account stored in metadata
  try {
    const { data: authData } = await supabase.auth.admin.getUserById(userId);
    const meta = authData?.user?.user_metadata || {};

    if (
      meta.monnify_account_number &&
      meta.monnify_account_number !== '6693364852' &&
      meta.monnify_account_number.length === 10
    ) {
      const storedAccountName = (
        meta.monnify_account_name ||
        meta.nin_citizen_name ||
        customerName ||
        meta.full_name ||
        rawName
      ).toUpperCase().trim();
      return {
        accountNumber: meta.monnify_account_number,
        bankName: meta.monnify_bank_name || 'Moniepoint',
        accountName: storedAccountName,
        accountReference: meta.monnify_account_reference || `MNV_${meta.monnify_account_number}`,
        kycStatus: meta.kyc_status || 'verified',
      };
    }
  } catch {}

  // If live reservation could not be completed and no existing valid NUBAN is stored:
  return { error: 'Monnify reserved-account credentials are not configured.' } as any;
}
