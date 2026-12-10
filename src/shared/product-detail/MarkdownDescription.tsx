import Markdown from "react-markdown";
import { checkHttpsUrl } from "@/shared/product-rules/links";
import styles from "./MarkdownDescription.module.css";

const allowedElements = [
  "a",
  "blockquote",
  "br",
  "code",
  "em",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "hr",
  "li",
  "ol",
  "p",
  "pre",
  "strong",
  "ul",
];

/**
 * Ürün açıklamasını ADR v8 §4.1’deki güvenli Markdown alt kümesiyle gösterir.
 * Saf bileşendir: vitrin sunucuda, form açıklama önizlemesi istemcide aynı alt kümeyle çizer.
 */
export function MarkdownDescription({ source }: { source: string }) {
  return (
    <div className={styles.markdown}>
      <Markdown
        skipHtml
        allowedElements={allowedElements}
        urlTransform={(url) => {
          const checked = checkHttpsUrl(url);
          return checked.ok ? checked.url : undefined;
        }}
        components={{
          a: ({ href, children }) => (href ? <a href={href}>{children}</a> : <>{children}</>),
          h1: ({ children }) => <h2>{children}</h2>,
          pre: ({ children }) => <pre className={styles.pre}>{children}</pre>,
        }}
      >
        {source}
      </Markdown>
    </div>
  );
}
