import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: ["@creit.tech/stellar-wallets-kit"],
  // ngrok (and similar tunnels) load the app from a non-localhost Host.
  // Next 16 blocks cross-origin access to /_next/* in development unless
  // the tunnel hostname is listed here — without this, login can look broken
  // because JS/CSS/HMR requests fail while the HTML shell still loads.
  allowedDevOrigins: [
    "*.ngrok-free.dev",
    "*.ngrok-free.app",
    "*.ngrok.app",
    "*.ngrok.io",
  ],
  async redirects() {
    return [
      // Use-case page renamed (SEO copy no longer names a region).
      { source: "/use-cases/pay-contractors-in-africa", destination: "/use-cases/pay-contractors-abroad", permanent: true },
    ];
  },
};

export default nextConfig;
