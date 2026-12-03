import type { NextConfig } from 'next';

const djangoApiUrl = process.env.DJANGO_API_URL || 'http://localhost:8000';

const nextConfig: NextConfig = {
  images: {
    unoptimized: true,
  },
  async rewrites() {
    return [
      {
        source: '/api/v1/:path*',
        destination: `${djangoApiUrl.replace(/\/$/, '')}/api/v1/:path*`,
      },
    ];
  },
};

export default nextConfig;
