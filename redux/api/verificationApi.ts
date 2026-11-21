import { baseApi } from './baseApi';
import { ApiResponse } from '@/models/common/ApiResponse';
import { NinVerificationData, BvnVerificationData, VerificationHistoryItem } from '@/models/verification/Verification';
import { supabase } from '@/lib/supabase/client';

export interface VerifyPayload {
  verification_type: 'nin' | 'phone' | 'demo' | 'bvn';
  nin?: string;
  phone_number?: string;
  firstname?: string;
  lastname?: string;
  dob?: string;
  gender?: string;
  bvn?: string;
  slip_type?: string;
  download_type?: string;
  download_only?: boolean;
  slip_download?: boolean;
  is_redownload?: boolean;
}

export const verificationApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    verifyIdentity: builder.mutation<ApiResponse<NinVerificationData | BvnVerificationData>, VerifyPayload>({
      query: (payload) => {
        const body: Record<string, unknown> = {
          ...payload,
          service: payload.verification_type === 'demo' ? 'demographic' : payload.verification_type,
          verification_type: payload.verification_type,
          slip_type: payload.slip_type || 'premium',
        };
        if (payload.phone_number) {
          body.phone = payload.phone_number;
          body.number = payload.phone_number;
        }
        if (payload.nin) {
          body.number = payload.nin;
        }
        if (payload.bvn) {
          body.number = payload.bvn;
        }
        if (payload.firstname) {
          body.first_name = payload.firstname;
        }
        if (payload.lastname) {
          body.last_name = payload.lastname;
        }
        return {
          url: 'api/verify',
          method: 'POST',
          body,
        };
      },
      invalidatesTags: ['VerificationHistory', 'User'],
    }),

    getVerificationHistory: builder.query<VerificationHistoryItem[], string>({
      queryFn: async (userId) => {
        try {
          if (!userId) return { data: [] };
          const { data, error } = await supabase
            .from('verification_history')
            .select('*')
            .eq('user_id', userId)
            .order('created_at', { ascending: false })
            .limit(20);

          if (error) {
            return { error: { status: 'CUSTOM_ERROR', error: error.message } };
          }
          return { data: (data as VerificationHistoryItem[]) || [] };
        } catch (err: unknown) {
          const message = err instanceof Error ? err.message : 'Failed to fetch verification history';
          return { error: { status: 'CUSTOM_ERROR', error: message } };
        }
      },
      providesTags: ['VerificationHistory'],
    }),
  }),
});

export const { useVerifyIdentityMutation, useGetVerificationHistoryQuery } = verificationApi;
