import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // Local integration tests run alongside the normal development server.
  distDir: process.env.PRAG_TEST_BUILD_DIR || '.next',
  httpAgentOptions: {
    keepAlive: true,
  },
  images: {
    remotePatterns: [
      { protocol: 'https', hostname: 'central.prag.global' },
      { protocol: 'https', hostname: 'prag.global' },
      { protocol: 'https', hostname: 'secure.gravatar.com' },
      { protocol: 'https', hostname: '*.wp.com' },
    ],
    formats: ['image/avif', 'image/webp'],
    minimumCacheTTL: 86400,
  },
  env: {
    NEXT_PUBLIC_STORE_URL: process.env.NEXT_PUBLIC_STORE_URL ?? 'https://prag.global',
  },
};

export default nextConfig;
