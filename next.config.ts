import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Oturum/cookie okuyan bileşenler <Suspense> içinde olmalı (docs/kararlar.md · B-06).
  cacheComponents: true,
  partialPrefetching: true,
};

export default nextConfig;
