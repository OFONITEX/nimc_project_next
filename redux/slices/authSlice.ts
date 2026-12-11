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
        accountName?: string;
        citizenName?: string;
        accountReference?: string;
        kycStatus?: string;
        nin?: string;
        photo?: string;
      }>
    ) => {
      if (state.currentUser) {
        state.currentUser.monnify_account_number = action.payload.accountNumber;
        state.currentUser.monnify_bank_name = action.payload.bankName;
        state.currentUser.monnify_account_reference = action.payload.accountReference;
        state.currentUser.kyc_status = action.payload.kycStatus || 'verified';
        if (action.payload.nin) {
          state.currentUser.nin = action.payload.nin;
        }
        if (action.payload.accountName) {
          state.currentUser.monnify_account_name = action.payload.accountName;
        }
        if (action.payload.citizenName) {
          state.currentUser.full_name = action.payload.citizenName;
        }
        if (action.payload.photo !== undefined) {
          state.currentUser.photo = action.payload.photo || undefined;
          state.currentUser.nin_photo = action.payload.photo || undefined;
        }
        if (!state.currentUser.user_metadata) {
          state.currentUser.user_metadata = {};
        }
        state.currentUser.user_metadata.nin_verified = true;
        if (action.payload.nin) {
          state.currentUser.user_metadata.nin = action.payload.nin;
        }
        if (action.payload.accountName) {
          state.currentUser.user_metadata.monnify_account_name = action.payload.accountName;
        }
        if (action.payload.citizenName) {
          state.currentUser.user_metadata.nin_citizen_name = action.payload.citizenName;
        }
        if (action.payload.photo !== undefined) {
          state.currentUser.user_metadata.photo = action.payload.photo || undefined;
          state.currentUser.user_metadata.nin_photo = action.payload.photo || undefined;
        }
        state.currentUser.user_metadata.monnify_account_number = action.payload.accountNumber;
        state.currentUser.user_metadata.monnify_bank_name = action.payload.bankName;
      }
    },
    updateUserProfilePhoto: (state, action: PayloadAction<string>) => {
      if (state.currentUser) {
        state.currentUser.photo = action.payload;
        state.currentUser.nin_photo = action.payload;
        if (!state.currentUser.user_metadata) {
          state.currentUser.user_metadata = {};
        }
        state.currentUser.user_metadata.photo = action.payload;
        state.currentUser.user_metadata.nin_photo = action.payload;
      }
    },
    clearAuth: (state) => {
      state.currentUser = null;
      state.isAuthenticated = false;
      state.isLoading = false;
    },
  },
});

export const {
  setAuthUser,
  setAuthLoading,
  updateWalletBalance,
  updateDedicatedAccount,
  updateUserProfilePhoto,
  clearAuth,
} = authSlice.actions;
export default authSlice.reducer;
