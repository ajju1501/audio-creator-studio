import type { Metadata } from 'next';
import Link from 'next/link';
import { Logo } from '../../components/bits';
import { DubApp } from '../../components/dub-app';

export const metadata: Metadata = { title: 'Dub my video | Audio Creator Studio' };

export default function Page() {
  return (
    <>
      <header className="top">
        <div className="wide">
          <p className="brand"><Link href="/" aria-label="Audio Creator Studio, home"><Logo /></Link></p>
          <Link className="button ink" href="/studio">Open studio</Link>
        </div>
      </header>
      <DubApp />
    </>
  );
}
