import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  // sharp é nativo: não deve ser empacotado.
  serverExternalPackages: ["sharp"],
  // A Revisão é o ecrã principal; o antigo Painel e as Ideias vivem agora em /criar.
  redirects: async () => [
    { source: "/", destination: "/conteudos", permanent: false },
    { source: "/ideias", destination: "/criar", permanent: false },
  ],
  // Fontes dos slides e skills são lidas do disco em runtime: incluí-las no deploy.
  outputFileTracingIncludes: {
    "/**": ["./assets/fonts/**", "./skills/**"],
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
