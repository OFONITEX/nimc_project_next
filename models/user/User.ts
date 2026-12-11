export type UserRole = 'admin' | 'agent' | 'operator';

export interface UserProfile {
  id: string;
  email: string;
  full_name: string;
  firstname: string;
  lastname: string;
  role: UserRole;
  wallet_balance: number;
  agent_nin_price?: number;
  agent_bvn_price?: number;
  referral_code?: string;
  referred_by?: string;
  created_at?: string;
  nin?: string;
  phone?: string;
  photo?: string;
  nin_photo?: string;
  monnify_account_number?: string;
  monnify_bank_name?: string;
  monnify_account_reference?: string;
  monnify_account_name?: string;
  kyc_status?: 'none' | 'verified' | 'failed' | string;
  user_metadata?: Record<string, any>;
}

export interface AuthSession {
  user: UserProfile | null;
  isAuthenticated: boolean;
  isLoading: boolean;
}
