import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: ["@ar/shared"],
  experimental: {
    externalDir: true
  }
};

export default nextConfig;
