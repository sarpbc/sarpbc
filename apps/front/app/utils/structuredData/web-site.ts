import { SITE_ORIGIN } from "@sarpbc/ui/config";
import { SCHEMA_ORG } from "./json-ld";
import type { JsonLdNode } from "./json-ld";
import { ORGANIZATION_ID } from "./organization";

interface WebSiteLd extends JsonLdNode {
  "@type": "WebSite";
  name: string;
  url: string;
  description: string;
  inLanguage: string[];
  publisher: { "@id": string };
}

export const buildWebSite = (options: { description: string }) =>
  ({
    "@context": SCHEMA_ORG,
    "@type": "WebSite",
    description: options.description,
    inLanguage: ["en", "fr"],
    name: "sarpbc.org",
    publisher: {
      "@id": ORGANIZATION_ID,
    },
    url: SITE_ORIGIN,
  }) satisfies WebSiteLd;
