import type { Metadata, Viewport } from 'next';
import { IBM_Plex_Mono } from 'next/font/google';
import { RisoFilters } from '@/components/art/RisoFilters';
import 'flag-icons/css/flag-icons.min.css';
import './globals.css';

const ibmPlexMono = IBM_Plex_Mono({
  subsets: ['latin'],
  weight: ['400', '500'],
  variable: '--font-plex-mono',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'JVRG · Infinite Sky',
  description: 'Hub visual multi-marcas — Alma West',
};

export const viewport: Viewport = {
  themeColor: '#2048ff',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="pt-BR"
      className={`${ibmPlexMono.variable} bg-[var(--sky-cobalt)]`}
    >
      <head>
        <link rel="preconnect" href="https://api.fontshare.com" />
        <link
          href="https://api.fontshare.com/v2/css?f[]=switzer@300,400,500,600,700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="min-h-screen bg-transparent font-sans text-[var(--ink-dark)] antialiased selection:bg-[#2048ff]/20 selection:text-slate-950">
        <RisoFilters />
        {children}
      </body>
    </html>
  );
}
