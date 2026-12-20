import type { Metadata } from 'next';
import { JambServicesPage } from '@/components/modules/jamb/JambServicesPage';

export const metadata: Metadata = {
  title: 'JAMB Services',
  description:
    'JAMB Original Result Slip print out, Admission Letter print out, Change of Course/Institution, and O-Level Upload.',
};

export default function Page() {
  return <JambServicesPage />;
}
