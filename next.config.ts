import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  images: {
    remotePatterns: [{ protocol: 'https', hostname: '*.supabase.co' }],
    formats: ['image/avif', 'image/webp'],
    // Адреси картинок унікальні (?v=… або новий файл), тож стиснуту копію можна тримати в кеші 31 день
    minimumCacheTTL: 2678400,
  },
};

export default nextConfig;
