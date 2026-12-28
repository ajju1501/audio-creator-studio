import type { Metadata, Viewport } from 'next';
import {
  Anek_Bangla, Anek_Devanagari, Anek_Gujarati, Anek_Gurmukhi, Anek_Kannada, Anek_Malayalam, Anek_Odia, Anek_Tamil, Anek_Telugu,
  Abril_Fatface, Anton, Archivo_Black, JetBrains_Mono, Permanent_Marker, Plus_Jakarta_Sans,
} from 'next/font/google';
import type { ReactNode } from 'react';
import './globals.css';

// Anek covers every Indian script the app supports. Titles use Anton for Latin letters and a heavy Anek for the rest.
// Only Latin and Telugu load up front. The browser fetches another script when its letters appear.
const latin = Plus_Jakarta_Sans({ subsets: ['latin'], variable: '--latin' });
const poster = Anton({ subsets: ['latin'], weight: '400', variable: '--anton' });
const block = Archivo_Black({ subsets: ['latin'], weight: '400', variable: '--block' });
const fat = Abril_Fatface({ subsets: ['latin'], weight: '400', variable: '--fat' });
const marker = Permanent_Marker({ subsets: ['latin'], weight: '400', variable: '--marker' });
const mono = JetBrains_Mono({ subsets: ['latin'], variable: '--mono' });
const telugu = Anek_Telugu({ subsets: ['telugu'], variable: '--telugu', adjustFontFallback: false });
const devanagari = Anek_Devanagari({ subsets: ['devanagari'], variable: '--devanagari', preload: false, adjustFontFallback: false });
const tamil = Anek_Tamil({ subsets: ['tamil'], variable: '--tamil', preload: false, adjustFontFallback: false });
const kannada = Anek_Kannada({ subsets: ['kannada'], variable: '--kannada', preload: false, adjustFontFallback: false });
const malayalam = Anek_Malayalam({ subsets: ['malayalam'], variable: '--malayalam', preload: false, adjustFontFallback: false });
const bangla = Anek_Bangla({ subsets: ['bengali'], variable: '--bangla', preload: false, adjustFontFallback: false });
const gujarati = Anek_Gujarati({ subsets: ['gujarati'], variable: '--gujarati', preload: false, adjustFontFallback: false });
const gurmukhi = Anek_Gurmukhi({ subsets: ['gurmukhi'], variable: '--gurmukhi', preload: false, adjustFontFallback: false });
const odia = Anek_Odia({ subsets: ['oriya'], variable: '--odia', preload: false, adjustFontFallback: false });
const fonts = [latin, poster, block, fat, marker, mono, telugu, devanagari, tamil, kannada, malayalam, bangla, gujarati, gurmukhi, odia].map((font) => font.variable).join(' ');

const title = 'Audio Creator Studio';
const description = 'Tell a story, hear the whole cast. Voices, music and videos in 11 Indian languages, made from your own story.';
// The picture shown with a shared link is app/opengraph-image.jpg.
export const metadata: Metadata = {
  metadataBase: new URL('https://audio-creator-studio.vercel.app'),
  title,
  description,
  openGraph: { title, description, siteName: title, type: 'website', locale: 'en_IN' },
  twitter: { card: 'summary_large_image', title, description },
};
export const viewport: Viewport = { themeColor: '#ffd91a' };

export default function RootLayout({ children }: { children: ReactNode }) {
  return <html lang="en" className={fonts}><body>{children}</body></html>;
}
