import type { Metadata } from 'next';
import { SelfServiceDelinkPage } from '@/components/modules/delink/SelfServiceDelinkPage';

export const metadata: Metadata = {
  title: 'Self Service Delink',
  description: 'Submit Self Service NIN Delink requests using your 11-digit NIN and email address.',
};

export default function Page() {
  return <SelfServiceDelinkPage />;
}
