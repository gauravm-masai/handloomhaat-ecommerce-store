import type { NextConfig } from "next";

// Catalogue pictures are served from the public Supabase Storage bucket.
const storageHost = process.env.SUPABASE_URL ? new URL(process.env.SUPABASE_URL) : null;

const nextConfig: NextConfig = {
  images: {
    remotePatterns: storageHost
      ? [{ protocol: "https", hostname: storageHost.hostname, pathname: "/storage/v1/object/public/**" }]
      : [],
  },
  // The header's Search opens the catalogue, which has the search box; "Sarees" opens its category.
  redirects: async () => [
    { source: "/search", destination: "/products", permanent: false },
    { source: "/sarees", destination: "/products?category=sarees", permanent: false },
  ],
  // CLAUDE.md holds the agent rules; stop `next dev` writing AGENTS.md.
  agentRules: false,
  experimental: { agentUpgrade: false },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
