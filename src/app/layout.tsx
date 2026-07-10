import type { Metadata, Viewport } from 'next';
import { Geist, Geist_Mono } from 'next/font/google';
import './globals.css';
import { AuthProvider } from '@/components/auth/AuthProvider';

const geistSans = Geist({
  variable: '--font-geist-sans',
  subsets: ['latin'],
});

const geistMono = Geist_Mono({
  variable: '--font-geist-mono',
  subsets: ['latin'],
});

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000'),
  applicationName: 'Okey Online',
  title: 'Okey Online',
  description: 'Klassisches türkisches Okey als kostenlos spielbare Web-App.',
  manifest: '/manifest.webmanifest',
  appleWebApp: {
    capable: true,
    title: 'Okey',
    statusBarStyle: 'black-translucent',
  },
  icons: {
    icon: [
      { url: '/favicon.ico', sizes: 'any' },
      { url: '/images/okey-logo.png', sizes: '1254x1254', type: 'image/png' },
    ],
    apple: [{ url: '/images/okey-logo.png', sizes: '1254x1254', type: 'image/png' }],
  },
  openGraph: {
    title: 'Okey Online',
    description: 'Klassisches türkisches Okey als kostenlos spielbare Web-App.',
    images: ['/images/okey-logo.png'],
  },
};

export const viewport: Viewport = {
  themeColor: '#2a160c',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="de" className={[geistSans.variable, geistMono.variable, 'h-full antialiased'].join(' ')}>
      <body className="min-h-full bg-background text-foreground">
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  );
}
