import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  allowedDevOrigins: ["localhost", "127.0.0.1", "192.168.0.146"],
  serverExternalPackages: ["@uswriting/exiftool", "@6over3/zeroperl-ts", "libheif-js"],
  outputFileTracingIncludes: {
    "/*": ["./node_modules/@6over3/zeroperl-ts/dist/cjs/zeroperl.wasm"],
  },
};

export default nextConfig;
