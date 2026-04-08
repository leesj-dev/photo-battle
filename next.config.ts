import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["@uswriting/exiftool", "@6over3/zeroperl-ts"],
  outputFileTracingIncludes: {
    "/*": ["./node_modules/@6over3/zeroperl-ts/dist/cjs/zeroperl.wasm"],
  },
};

export default nextConfig;
