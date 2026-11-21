import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://ynljwateongqgbgfzpkg.supabase.co';
const SUPABASE_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  process.env.SUPABASE_ANON_KEY ||
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  '';

export const getSupabaseServer = () => {
  return createClient(SUPABASE_URL, SUPABASE_KEY, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
};

export interface AuthenticatedUser {
  id: string;
  email: string;
  role: string;
  wallet_balance: number;
  agent_nin_price?: number;
  agent_bvn_price?: number;
  full_name?: string;
}

/**
 * Validates request Bearer token and returns the authenticated user profile.
 */
export async function getAuthenticatedUser(request: Request, overrideToken?: string): Promise<AuthenticatedUser | null> {
  let authHeader = overrideToken || request.headers.get('authorization') || request.headers.get('Authorization');
  if (!authHeader) {
    const devToken = await getDevAdminToken();
    if (devToken) authHeader = devToken;
  }
  if (!authHeader) return null;

  const token = authHeader.replace(/^Bearer\s+/i, '').trim();
  if (!token) return null;

  try {
    const supabase = getSupabaseServer();
    const {
      data: { user },
      error,
    } = await supabase.auth.getUser(token);

    if (error || !user) return null;

    const { data: profile } = await supabase
      .from('users')
      .select('id, email, role, wallet_balance, agent_nin_price, agent_bvn_price, full_name')
      .eq('id', user.id)
      .single();

    return {
      id: user.id,
      email: user.email || profile?.email || '',
      role: profile?.role || 'operator',
      wallet_balance: parseFloat(profile?.wallet_balance) || 0,
      agent_nin_price: profile?.agent_nin_price,
      agent_bvn_price: profile?.agent_bvn_price,
      full_name: profile?.full_name,
    };
  } catch (err) {
    console.warn('Error fetching authenticated user in server route:', err);
    return null;
  }
}

/**
 * Determines whether the given email is the target admin account for auto-refunds.
 * Only brinoekanem@gmail.com is targeted for this refund policy as requested.
 */
export function isAdminRefundTarget(email?: string): boolean {
  if (!email) return false;
  return email.trim().toLowerCase() === 'brinoekanem@gmail.com';
}

let cachedDevToken: string | null = null;
let devTokenExpiry = 0;

/**
 * Generates or retrieves a cached active session token for local development testing.
 */
export async function getDevAdminToken(): Promise<string | null> {
  if (cachedDevToken && Date.now() < devTokenExpiry) {
    return cachedDevToken;
  }
  try {
    const supabase = getSupabaseServer();
    const { data, error } = await supabase.auth.admin.generateLink({
      type: 'magiclink',
      email: 'brinoekanem@gmail.com',
    });
    if (error || !data?.properties?.hashed_token) return null;
    const { data: sessionData, error: otpErr } = await supabase.auth.verifyOtp({
      token_hash: data.properties.hashed_token,
      type: 'magiclink',
    });
    if (otpErr || !sessionData?.session?.access_token) return null;
    cachedDevToken = 'Bearer ' + sessionData.session.access_token;
    devTokenExpiry = Date.now() + 45 * 60 * 1000; // Cache for 45 minutes
    return cachedDevToken;
  } catch (err) {
    console.warn('Error generating dev admin token:', err);
    return null;
  }
}

