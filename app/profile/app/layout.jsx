import './globals.css';
import Navbar from '../components/Navbar';

export const metadata = {
  title: 'Gojek Dota Cup | Mix Team Tournament & MMR',
  description: 'Platform Turnamen Dota 2 Mix Team dengan Spin Wheel Draft, Bagan Turnamen, dan Sistem MMR.',
};

export default function RootLayout({ children }) {
  return (
    <html lang="id">
      <body className="min-h-screen bg-[#0b0e14] text-gray-100">
        <Navbar />
        <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          {children}
        </main>
      </body>
    </html>
  );
}
