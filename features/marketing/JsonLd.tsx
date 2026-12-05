import { serializeJsonLd, type JsonLdObject } from "./jsonLd";

/** Renders static, non-user-derived structured data. */
export function JsonLd({ data }: { data: JsonLdObject | JsonLdObject[] }) {
  return (
    // Built from our own static content; `<` is escaped in serializeJsonLd.
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: serializeJsonLd(data) }}
    />
  );
}
