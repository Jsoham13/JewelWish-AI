/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  transpilePackages: ['@jewelwish/shared'],
  images: {
    unoptimized: true,
  },
};

export default nextConfig;
