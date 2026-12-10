/** @type {import('next').NextConfig} */
const nextConfig = {
  transpilePackages: ["@kasatgas/shared"],
  eslint: {
    // Monorepo lint setup is intentionally skipped; builds must not fail on lint.
    ignoreDuringBuilds: true,
  },
  reactStrictMode: true,
};

export default nextConfig;
