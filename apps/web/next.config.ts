import type { NextConfig } from "next";
import { PHASE_DEVELOPMENT_SERVER } from "next/constants";
import { networkInterfaces } from "node:os";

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

  // Phones on the same Wi-Fi reach this computer by its network address, never by `localhost`.
  const addresses = Object.values(networkInterfaces()).flatMap((list) => list ?? []);
  const lanAddress = addresses.find(({ family, internal }) => family === "IPv4" && !internal)?.address;
  return {
    ...nextConfig,
    ...(lanAddress && { allowedDevOrigins: [lanAddress], env: { LAN_ADDRESS: lanAddress } }),
    rewrites: async () => [{ source: "/api/:path*", destination: "http://localhost:8787/api/:path*" }],
  };
}
