export interface WalletTransaction {
  id: string;
  user_id: string;
  amount: number;
  reference: string;
  status: 'successful' | 'pending' | 'failed';
  payment_method?: string;
  created_at: string;
}

export interface MonnifyPaymentOptions {
  amount: number;
  currency: string;
  reference: string;
  customerName: string;
  customerFullName?: string;
  customerEmail: string;
  apiKey: string;
  contractCode: string;
  paymentDescription: string;
  isTestMode: boolean;
  paymentMethods?: string[];
  onLoadStart?: () => void;
  onLoadComplete?: () => void;
  onComplete: (response: any) => void;
  onClose: (data?: any) => void;
}

declare global {
  interface Window {
    MonnifySDK?: {
      initialize: (options: MonnifyPaymentOptions) => void;
    };
  }
}
