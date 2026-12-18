import { get_collection_share } from "../share";
import { CollectionSharePanel } from "./CollectionSharePanel";

type Props = { slug: string; title: string; allow_embed: boolean };

/** Koleksiyon sayfasındaki "Paylaş" bölümü (T-131 · US-8.2.3). Yalnızca yayındaki koleksiyonda çizilir. */
export async function CollectionShare({ slug, title, allow_embed }: Props) {
  return (
    <CollectionSharePanel
      slug={slug}
      title={title}
      share={await get_collection_share(slug, allow_embed)}
    />
  );
}
