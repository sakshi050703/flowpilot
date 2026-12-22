/** @type {import('next').NextConfig} */
const nextConfig = {
  // The browser talks to the Next.js origin only; /api is proxied to Express.
  // This keeps the refresh-token cookie first-party, which removes a whole class
  // of cross-site cookie problems on free hosting. See DECISIONS.md.
  async rewrites() {
    const apiBase = process.env.API_BASE_URL ?? 'http://localhost:4000';
    return [{ source: '/api/:path*', destination: `${apiBase}/api/:path*` }];
  },
};

export default nextConfig;
