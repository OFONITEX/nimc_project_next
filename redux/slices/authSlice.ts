import { createSlice, PayloadAction } from '@reduxjs/toolkit';
import { UserProfile } from '@/models/user/User';

interface AuthState {
  currentUser: UserProfile | null;
  isAuthenticated: boolean;
  isLoading: boolean;
}

const initialState: AuthState = {
  currentUser: null,
  isAuthenticated: false,
  isLoading: true,
};

export const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    setAuthUser: (state, action: PayloadAction<UserProfile | null>) => {
      state.currentUser = action.payload;
      state.isAuthenticated = !!action.payload;
      state.isLoading = false;
    },
    setAuthLoading: (state, action: PayloadAction<boolean>) => {
      state.isLoading = action.payload;
    },
    updateWalletBalance: (state, action: PayloadAction<number>) => {
      if (state.currentUser) {
        state.currentUser.wallet_balance = action.payload;
      }
    },
    updateDedicatedAccount: (
      state,
      action: PayloadAction<{
        accountNumber: string;
        bankName: string;
        accountReference?: string;
        kycStatus?: string;
      }>
    ) => {
      if (state.currentUser) {
        state.currentUser.monnify_account_number = action.payload.accountNumber;
        state.currentUser.monnify_bank_name = action.payload.bankName;
        state.currentUser.monnify_account_reference = action.payload.accountReference;
        state.currentUser.kyc_status = action.payload.kycStatus || 'verified';
      }
    },
    clearAuth: (state) => {
      state.currentUser = null;
      state.isAuthenticated = false;
      state.isLoading = false;
    },
  },
});

export const { setAuthUser, setAuthLoading, updateWalletBalance, updateDedicatedAccount, clearAuth } = authSlice.actions;
export default authSlice.reducer;
