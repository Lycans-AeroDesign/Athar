import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactCompiler: true,
  poweredByHeader: false,
  // Static export: `npm run build` writes a plain site to `out/` that any
  // static host (GitHub Pages, Netlify, nginx, ...) can serve.
  output: "export",
  // Static hosts have no image optimisation server; serve images as-is.
  images: { unoptimized: true },
  // Path the site is served under, e.g. "/Athar" for a GitHub Pages project
  // site at <org>.github.io/Athar. Empty on a custom domain.
  basePath: process.env.NEXT_PUBLIC_BASE_PATH || undefined,
};

export default nextConfig;
