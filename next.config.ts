import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Evita que Next tome otra carpeta como raíz (hay un package-lock.json en el perfil del usuario)
  outputFileTracingRoot: process.cwd(),
  experimental: {
    // Permite subir adjuntos de hasta ~4 MB desde server actions
    serverActions: { bodySizeLimit: "5mb" },
  },
};

export default nextConfig;
