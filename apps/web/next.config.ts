import { existsSync } from "node:fs";
import type { NextConfig } from "next";

// Root .env is the single env file; loadEnvFile does not override set variables.
if (existsSync("../../.env")) process.loadEnvFile("../../.env");

const nextConfig: NextConfig = {
  transpilePackages: ["@riuh/shared", "@riuh/db"],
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
