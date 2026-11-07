import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Evita que Next tome otra carpeta como raíz (hay un package-lock.json en el perfil del usuario)
  outputFileTracingRoot: process.cwd(),
  // El generador de PDF (bitácora mensual) se usa tal cual en el servidor, sin empaquetar
  serverExternalPackages: ["@react-pdf/renderer"],
  // Archivos que el PDF lee del disco y Vercel no detecta solo:
  // el logo del encabezado y las fuentes estándar de pdfkit (se cargan con require dinámico)
  outputFileTracingIncludes: {
    "/api/reportes/mensual/[periodo]": [
      "./public/brand/**",
      "./node_modules/pdfkit/js/standard-fonts/**",
      "./node_modules/pdfkit/js/data/**",
      "./node_modules/pdfkit/package.json",
    ],
  },
  experimental: {
    // Permite subir adjuntos de hasta ~4 MB desde server actions
    serverActions: { bodySizeLimit: "5mb" },
  },

  /* ───────── Protección del código en producción ───────── */
  // Sin mapas de código fuente: en el navegador solo se ve el código minificado
  productionBrowserSourceMaps: false,
  // No anunciar que la app usa Next.js
  poweredByHeader: false,
  compiler: {
    // Quita los console.log del código que llega al navegador (deja errores y avisos)
    removeConsole: process.env.NODE_ENV === "production" ? { exclude: ["error", "warn"] } : false,
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          // Nadie puede mostrar la app dentro de otra página (evita engaños tipo clickjacking)
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
          { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
        ],
      },
    ];
  },
};

export default nextConfig;
