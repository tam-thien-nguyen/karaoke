import type { NextConfig } from "next";
import { PHASE_DEVELOPMENT_SERVER } from "next/constants";

const nextConfig: NextConfig = {
  experimental: {
    agentFeedback: true,
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

// Static export has no rewrites, so only `next dev` forwards the API to `wrangler dev`.
export default function config(phase: string): NextConfig {
  if (phase !== PHASE_DEVELOPMENT_SERVER) return { ...nextConfig, output: "export" };
  return {
    ...nextConfig,
    rewrites: async () => [{ source: "/api/:path*", destination: "http://localhost:8787/api/:path*" }],
  };
}
