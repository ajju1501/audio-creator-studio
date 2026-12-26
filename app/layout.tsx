import type { Metadata, Viewport } from 'next';
import {
  Anek_Bangla, Anek_Devanagari, Anek_Gujarati, Anek_Gurmukhi, Anek_Kannada, Anek_Malayalam, Anek_Odia, Anek_Tamil, Anek_Telugu,
  Fraunces, JetBrains_Mono, Noto_Serif_Devanagari, Noto_Serif_Tamil, Noto_Serif_Telugu, Plus_Jakarta_Sans,
} from 'next/font/google';
import type { ReactNode } from 'react';
import './globals.css';

// Anek covers every Indian script the app supports. Titles use a serif where one is loaded.
// Only Latin and Telugu load up front. The browser fetches another script when its letters appear.
const latin = Plus_Jakarta_Sans({ subsets: ['latin'], variable: '--latin' });
const display = Fraunces({ subsets: ['latin'], variable: '--display' });
const mono = JetBrains_Mono({ subsets: ['latin'], variable: '--mono' });
const serifTelugu = Noto_Serif_Telugu({ subsets: ['telugu'], variable: '--serif-telugu', preload: false, adjustFontFallback: false });
const serifDevanagari = Noto_Serif_Devanagari({ subsets: ['devanagari'], variable: '--serif-devanagari', preload: false, adjustFontFallback: false });
const serifTamil = Noto_Serif_Tamil({ subsets: ['tamil'], variable: '--serif-tamil', preload: false, adjustFontFallback: false });
const telugu = Anek_Telugu({ subsets: ['telugu'], variable: '--telugu', adjustFontFallback: false });
const devanagari = Anek_Devanagari({ subsets: ['devanagari'], variable: '--devanagari', preload: false, adjustFontFallback: false });
const tamil = Anek_Tamil({ subsets: ['tamil'], variable: '--tamil', preload: false, adjustFontFallback: false });
const kannada = Anek_Kannada({ subsets: ['kannada'], variable: '--kannada', preload: false, adjustFontFallback: false });
const malayalam = Anek_Malayalam({ subsets: ['malayalam'], variable: '--malayalam', preload: false, adjustFontFallback: false });
const bangla = Anek_Bangla({ subsets: ['bengali'], variable: '--bangla', preload: false, adjustFontFallback: false });
const gujarati = Anek_Gujarati({ subsets: ['gujarati'], variable: '--gujarati', preload: false, adjustFontFallback: false });
const gurmukhi = Anek_Gurmukhi({ subsets: ['gurmukhi'], variable: '--gurmukhi', preload: false, adjustFontFallback: false });
const odia = Anek_Odia({ subsets: ['oriya'], variable: '--odia', preload: false, adjustFontFallback: false });
const fonts = [latin, display, mono, serifTelugu, serifDevanagari, serifTamil, telugu, devanagari, tamil, kannada, malayalam, bangla, gujarati, gurmukhi, odia].map((font) => font.variable).join(' ');

export const metadata: Metadata = {
  title: 'Audio Creator Studio',
  description: 'Turn one story script into a full-cast Indian audio episode with voices, music and files for your video editor.',
};
export const viewport: Viewport = { themeColor: '#0f1015' };

export default function RootLayout({ children }: { children: ReactNode }) {
  return <html lang="en" className={fonts}><body>{children}</body></html>;
}
