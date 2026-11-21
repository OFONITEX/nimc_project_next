import type { Metadata } from 'next';
import { ModificationIpePage } from '@/components/modules/modification-ipe/ModificationIpePage';

export const metadata: Metadata = {
  title: 'Modification IPE Clearance | OFONITECH SOLUTIONZ',
  description: 'Submit and track NIMC Modification IPE clearance using 15-character tracking IDs.',
};

export default function Page() {
  return <ModificationIpePage />;
}

