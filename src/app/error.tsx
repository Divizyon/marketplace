"use client";

/** Beklenmeyen hatalar için son savunma. Beklenen hatalar Result kalıbıyla yönetilir. */
export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <section className="stack">
      <h1>Bir şeyler ters gitti</h1>
      <div>
        <button onClick={reset}>Tekrar dene</button>
      </div>
    </section>
  );
}
