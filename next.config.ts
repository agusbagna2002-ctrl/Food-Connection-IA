import type { NextConfig } from "next";

export default {
  poweredByHeader: false,
  experimental: { serverActions: { bodySizeLimit: "4mb" } }, // planillas de contactos
  headers: async () => [{
    source: "/:path*",
    headers: [
      { key: "X-Frame-Options", value: "DENY" },
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "Referrer-Policy", value: "same-origin" },
      { key: "X-Robots-Tag", value: "noindex" },
    ],
  }],
} satisfies NextConfig;
