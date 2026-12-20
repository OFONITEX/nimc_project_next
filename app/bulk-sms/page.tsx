import type { Metadata } from 'next';
import { BulkSmsPage } from '@/components/modules/bulk-sms/BulkSmsPage';

export const metadata: Metadata = {
  title: 'Bulk SMS',
  description: 'Send Bulk SMS to multiple Nigerian contacts using your brand name at ₦10 per SMS page.',
};

export default function Page() {
  return <BulkSmsPage />;
}
