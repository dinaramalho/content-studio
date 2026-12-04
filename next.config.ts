import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  // sharp é nativo: não deve ser empacotado.
  serverExternalPackages: ["sharp"],
  // As fontes dos slides são lidas do disco em runtime: incluí-las no deploy.
  outputFileTracingIncludes: {
    "/**": ["./assets/fonts/**"],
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

export default nextConfig;
