import { listPublicProductLinks } from "../queries";

export async function ProductLinks({ productId }: { productId: string }) {
  const links = await listPublicProductLinks(productId);

  if (!links.ok) return <p className="muted">{links.error}</p>;
  if (!links.data.length) return null;

  return (
    <section aria-labelledby="product-links-heading" className="stack">
      <h2 id="product-links-heading">Bağlantılar</h2>
      <ul>
        {links.data.map((link) => (
          <li key={link.linkType}>
            <a href={link.url} target="_blank" rel="noopener noreferrer">
              {link.title}
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
