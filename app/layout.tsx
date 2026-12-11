import type { Metadata, Viewport } from 'next';
import { Inter } from 'next/font/google';
import '@/app/globals.css';
import { Providers } from '@/app/providers';
import { AppShell } from '@/components/layout/AppShell';
import { WhatsAppFloatingButton } from '@/components/ui/molecules/WhatsAppFloatingButton';

const inter = Inter({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-inter',
});

export const viewport: Viewport = {
  themeColor: '#008751',
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
};

export const metadata: Metadata = {
  title: {
    default: 'OFONITECH SOLUTIONZ — Identity Verification & Technology Solutions | myninverify.com',
    template: '%s | OFONITECH SOLUTIONZ',
  },
  description: 'Enterprise NIN Verification, BVN Services, Identity APIs, and Custom Technology Solutions in Nigeria (myninverify.com).',
  manifest: '/manifest.webmanifest',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'myninverify',
  },
  other: {
    'mobile-web-app-capable': 'yes',
  },
  icons: {
    icon: '/img/ofonitech_logo.jpg',
    shortcut: '/img/ofonitech_logo.jpg',
    apple: '/img/ofonitech_logo.jpg',
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={inter.variable}>
      <head>
        <link
          rel="stylesheet"
          href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css"
        />
        <script defer src="https://sdk.monnify.com/plugin/monnify.js"></script>
        <script defer src="https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js"></script>
        <script defer src="https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js"></script>
        <script defer src="https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js"></script>
        <script
          dangerouslySetInnerHTML={{
            __html: `
              if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
                window.addEventListener('load', function() {
                  navigator.serviceWorker.register('/sw.js').catch(function(){});
                });
              }
            `,
          }}
        />
      </head>
      <body className="min-h-screen bg-background text-foreground font-sans antialiased">
        <Providers>
          <AppShell>{children}</AppShell>
          <WhatsAppFloatingButton />
        </Providers>
      </body>
    </html>
  );
}
