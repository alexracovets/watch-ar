import type { NextConfig } from 'next';

// Static export: the whole app runs in the browser (camera, tracking, rendering),
// so it can be hosted on any static host. NEXT_PUBLIC_BASE_PATH sets a sub-path,
// e.g. "/watchAR" for GitHub Pages project sites.
const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? '';

const nextConfig: NextConfig = {
  output: 'export',
  basePath,
  images: { unoptimized: true },
  reactStrictMode: true,
};

export default nextConfig;
