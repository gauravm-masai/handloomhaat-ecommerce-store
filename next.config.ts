import type { NextConfig } from "next";

// Catalogue pictures are served from the public Supabase Storage bucket.
const storageHost = process.env.SUPABASE_URL ? new URL(process.env.SUPABASE_URL) : null;

const nextConfig: NextConfig = {
  images: {
    remotePatterns: storageHost
      ? [{ protocol: "https", hostname: storageHost.hostname, pathname: "/storage/v1/object/public/**" }]
      : [],
  },
  // The header's Search opens the catalogue with its search box focused; "Sarees" opens its category.
  redirects: async () => [
    { source: "/search", destination: "/products?focus=search", permanent: false },
    { source: "/sarees", destination: "/products?category=sarees", permanent: false },
    // My Account pages moved under /account; old bookmarks and links already saved in the database still land.
    { source: "/orders", destination: "/account/orders", permanent: false },
    { source: "/orders/:path*", destination: "/account/orders/:path*", permanent: false },
    { source: "/returns", destination: "/account/returns", permanent: false },
    { source: "/wishlist", destination: "/account/wishlist", permanent: false },
  ],
  // No Next.js badge over the storefront during the demo.
  devIndicators: false,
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
