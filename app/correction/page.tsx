import type { Metadata } from 'next';
import { DataCorrectionPage } from '@/components/modules/correction/DataCorrectionPage';

export const metadata: Metadata = {
  title: 'NIN Data Correction',
  description:
    'Submit NIN data corrections for Date of Birth, DOB above 5 years, Name, Phone Number, Address, and LGA of Origin.',
};

export default function Page() {
  return <DataCorrectionPage />;
}
