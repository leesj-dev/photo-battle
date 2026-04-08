import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["exiftool-vendored", "exiftool-vendored.pl"],
  outputFileTracingIncludes: {
    "/*": [
      "./node_modules/exiftool-vendored.pl/index.js",
      "./node_modules/exiftool-vendored.pl/bin/**",
    ],
  },
};

export default nextConfig;
