import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'My Life',
  description: 'A private life database: journal, goals, health, travel and memories.',
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className="antialiased">
      <body className="min-h-screen">{children}</body>
    </html>
  );
}
