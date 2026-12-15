import type { Metadata, Viewport } from 'next';
import { Geist, Geist_Mono } from 'next/font/google';
import { TooltipProvider } from '@/components/ui/tooltip';
import './globals.css';

const sans = Geist({ subsets: ['latin'], variable: '--font-sans' });
const mono = Geist_Mono({ subsets: ['latin'], variable: '--font-mono' });

export const metadata: Metadata = {
  title: 'WatchAR — watch try-on',
  description: 'Real-time webcam watch try-on. Runs locally in the browser.',
  icons: {
    icon: "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Ccircle cx='16' cy='16' r='11' fill='%23e0a96d'/%3E%3Ccircle cx='16' cy='16' r='8' fill='%23fff'/%3E%3Cpath d='M16 10v6l4 2' stroke='%23222' stroke-width='2' fill='none'/%3E%3C/svg%3E",
  },
};

export const viewport: Viewport = { colorScheme: 'dark', themeColor: '#0a0a0a', viewportFit: 'cover' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`dark ${sans.variable} ${mono.variable}`}>
      <body className="antialiased">
        <TooltipProvider delayDuration={300}>{children}</TooltipProvider>
      </body>
    </html>
  );
}
