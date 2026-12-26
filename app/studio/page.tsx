import type { Metadata } from 'next';
import { StudioApp } from '../../components/studio-app';

export const metadata: Metadata = { title: 'Studio | Audio Creator Studio' };

export default function Page() {
  return <StudioApp />;
}
