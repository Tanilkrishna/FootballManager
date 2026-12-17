/** @type {import('next').NextConfig} */
const nextConfig = {
  transpilePackages: ['@fbm/engine', '@fbm/db'],
  experimental: {
    serverComponentsExternalPackages: ['@prisma/client'],
  },
  webpack: (config) => {
    config.externals.push({
      '@prisma/client': 'commonjs @prisma/client',
    });
    return config;
  },
};

export default nextConfig;
