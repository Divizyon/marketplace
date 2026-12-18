import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Oturum/cookie okuyan bileşenler <Suspense> içinde olmalı (docs/kararlar.md · B-06).
  cacheComponents: true,
  partialPrefetching: true,
  // Next.js'in AGENTS.md'ye eklediği İngilizce blok kapalı; içeriği AGENTS.md · Next.js 16'da.
  agentRules: false,
  // Sunum Service Worker'ının önbellek sürümü (T-107): her build'de değişen, public bir değer.
  env: { SW_VERSION: process.env.VERCEL_GIT_COMMIT_SHA ?? String(Date.now()) },
};

export default nextConfig;
