import type { NextConfig } from 'next';

const config: NextConfig = {
  poweredByHeader: false,
  reactStrictMode: true,
  productionBrowserSourceMaps: false,
  // Playwright and curl use 127.0.0.1 while the browser usually opens localhost.
  allowedDevOrigins: ['127.0.0.1'],
  outputFileTracingIncludes: { '/api/**': ['./data/curated/**'] },
  async headers() {
    // Content-Security-Policy is set per request in src/proxy.ts because it carries a nonce.
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
        ],
      },
    ];
  },
};
export default config;
