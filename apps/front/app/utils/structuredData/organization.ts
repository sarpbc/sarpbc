import { SITE_ORIGIN } from "@sarpbc/ui/config";
import { SCHEMA_ORG } from "./json-ld";
import type { JsonLdNode } from "./json-ld";

export const ORGANIZATION_ID = `${SITE_ORIGIN}/#organization`;

interface ContactPointLd extends JsonLdNode {
  "@type": "ContactPoint";
  email: string;
  contactType: string;
  url: string;
}

interface OrganizationLd extends JsonLdNode {
  "@type": "Organization";
  "@id": string;
  name: string;
  description: string;
  url: string;
  logo: string;
  email: string;
  sameAs: string[];
  contactPoint: ContactPointLd[];
}

export const buildOrganization = (options: { description: string }) =>
  ({
    "@context": SCHEMA_ORG,
    "@id": ORGANIZATION_ID,
    "@type": "Organization",
    contactPoint: [
      {
        "@type": "ContactPoint",
        contactType: "customer support",
        email: "contact@sarpbc.org",
        url: `${SITE_ORIGIN}/contact`,
      },
    ],
    description: options.description,
    email: "contact@sarpbc.org",
    logo: `${SITE_ORIGIN}/sarpbc.svg`,
    name: "sarpbc.org",
    sameAs: ["https://x.com/SARPBCorg", "https://github.com/sarpbc/sarpbc"],
    url: SITE_ORIGIN,
  }) satisfies OrganizationLd;
