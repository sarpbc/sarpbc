const STAND_IN_PREFIX = "org.sarpbc.redirect:/";

const FORBIDDEN_SCHEMES = new Set([
  "data:",
  "file:",
  "ftp:",
  // oxlint-disable-next-line no-script-url
  "javascript:",
  "mailto:",
  "vbscript:",
]);

const LOOPBACK_HOSTS = new Set(["127.0.0.1", "[::1]", "localhost"]);

const parse = (uri: string) => (URL.canParse(uri) ? new URL(uri) : null);

const isPrivateUse = (uri: string) => {
  const url = parse(uri);

  return (
    url !== null &&
    url.protocol !== "http:" &&
    url.protocol !== "https:" &&
    !FORBIDDEN_SCHEMES.has(url.protocol) &&
    !uri.includes("#")
  );
};

const isNativeRedirect = (url: URL) =>
  url.protocol !== "https:" || LOOPBACK_HOSTS.has(url.hostname);

const toStandIn = (uri: string) =>
  isPrivateUse(uri) ? `${STAND_IN_PREFIX}${Buffer.from(uri).toString("hex")}` : uri;

const fromStandIn = (uri: string) => {
  if (!uri.startsWith(STAND_IN_PREFIX)) {
    return uri;
  }

  const decoded = Buffer.from(uri.slice(STAND_IN_PREFIX.length), "hex").toString();

  return isPrivateUse(decoded) ? decoded : uri;
};

export interface ClientRegistration {
  application_type?: string;
  redirect_uris: string[];
}

/**
 * Better Auth refuses private-use redirect schemes such as `cursor://`, which desktop MCP
 * clients register. They are stored under a stand-in URI and restored in the response.
 */
export const toValidatedRegistration = <T extends ClientRegistration>(body: T) => {
  const native = body.redirect_uris.some((uri) => {
    const url = parse(uri);

    return url !== null && isNativeRedirect(url);
  });

  return {
    ...body,
    application_type: body.application_type ?? (native ? "native" : undefined),
    redirect_uris: body.redirect_uris.map(toStandIn),
  } satisfies T;
};

export const toRequestedRedirectUris = (uris: string[]) =>
  uris.some((uri) => uri.startsWith(STAND_IN_PREFIX)) ? uris.map(fromStandIn) : null;

export const isRegisteredStandIn = (uri: string, registeredUris: readonly string[]) => {
  const standIn = toStandIn(uri);

  return standIn !== uri && registeredUris.includes(standIn);
};
