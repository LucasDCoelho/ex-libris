import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // App pessoal e local: sem Cache Components, tudo dinâmico por padrão.
  // Libera o celular na mesma rede Wi-Fi a acessar o servidor de dev.
  allowedDevOrigins: ["192.168.*.*", "10.*.*.*", "172.16.*.*"],
  images: { unoptimized: true },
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
