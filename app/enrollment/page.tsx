import type { Metadata } from 'next';
import { NinEnrollmentPage } from '@/components/modules/enrollment/NinEnrollmentPage';

export const metadata: Metadata = {
  title: 'NIN Appearance Enrollment',
  description:
    'NIN Appearance Enrollment (non-appearance category) for Child (below 16 years) and Adult (16 years & above), with previous-NIN IPE clearance fact-check.',
};

export default function Page() {
  return <NinEnrollmentPage />;
}
