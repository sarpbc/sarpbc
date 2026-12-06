export const SCHEMA_ORG = "https://schema.org";

type JsonLdPrimitive = string | number | boolean;

interface JsonLdReference {
  "@id": string;
}

type JsonLdValue = JsonLdPrimitive | JsonLdNode | JsonLdReference | JsonLdValue[];

export interface JsonLdNode {
  "@context"?: string;
  "@type": string;
  "@id"?: string;
  [key: string]: JsonLdValue | undefined;
}

export const serializeJsonLd = (data: JsonLdNode) =>
  JSON.stringify(data).replaceAll("<", "\\u003c");
