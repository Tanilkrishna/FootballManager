import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Football Manager — Career Edition',
  description: 'Realistic single-player football management career experience.',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen bg-background text-slate-100 antialiased selection:bg-emerald-500/20 selection:text-emerald-300">
        {children}
      </body>
    </html>
  );
}
