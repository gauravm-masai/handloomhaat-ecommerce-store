import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // CLAUDE.md holds the agent rules; stop `next dev` writing AGENTS.md.
  agentRules: false,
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
