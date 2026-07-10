import type { Metadata } from 'next';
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
  title: 'Okey Online',
  description: 'Klassisches türkisches Okey als kostenlos spielbare Web-App.',
  icons: {
    icon: '/images/okey-logo.png',
    apple: '/images/okey-logo.png',
  },
  openGraph: {
    title: 'Okey Online',
    description: 'Klassisches türkisches Okey als kostenlos spielbare Web-App.',
    images: ['/images/okey-logo.png'],
  },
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
