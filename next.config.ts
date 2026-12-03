import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Oturum/cookie okuyan bileşenler <Suspense> içinde olmalı (docs/kararlar.md · B-06).
  cacheComponents: true,
  partialPrefetching: true,
  // Next.js'in AGENTS.md'ye eklediği İngilizce blok kapalı; içeriği AGENTS.md · Next.js 16'da.
  agentRules: false,
};

export default nextConfig;
