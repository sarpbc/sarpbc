import { BlockList, isIP } from "node:net";
import { timingSafeEqual } from "node:crypto";
import { INTERNAL_API_HEADER, INTERNAL_CLIENT_HEADER } from "./internal-api";
import { isNonEmptyString } from "./text";

type HeaderValue = string | string[] | undefined | null;

const family = (ip: string) => (isIP(ip) === 6 ? "ipv6" : "ipv4");

const blockList = (subnets: readonly string[]) => {
  const list = new BlockList();

  for (const subnet of subnets) {
    const [address = "", prefix] = subnet.split("/");

    list.addSubnet(address, Number(prefix), family(address));
  }

  return list;
};

const cloudflare = blockList([
  "173.245.48.0/20",
  "103.21.244.0/22",
  "103.22.200.0/22",
  "103.31.4.0/22",
  "141.101.64.0/18",
  "108.162.192.0/18",
  "190.93.240.0/20",
  "188.114.96.0/20",
  "197.234.240.0/22",
  "198.41.128.0/17",
  "162.158.0.0/15",
  "104.16.0.0/13",
  "104.24.0.0/14",
  "172.64.0.0/13",
  "131.0.72.0/22",
  "2400:cb00::/32",
  "2606:4700::/32",
  "2803:f800::/32",
  "2405:b500::/32",
  "2405:8100::/32",
  "2a06:98c0::/29",
  "2c0f:f248::/32",
]);

const trustedProxy = blockList([
  "127.0.0.0/8",
  "10.0.0.0/8",
  "172.16.0.0/12",
  "192.168.0.0/16",
  "::1/128",
  "fc00::/7",
]);

const nonPublic = blockList([
  "0.0.0.0/8",
  "10.0.0.0/8",
  "127.0.0.0/8",
  "169.254.0.0/16",
  "172.16.0.0/12",
  "192.168.0.0/16",
  "100.64.0.0/10",
  "::1/128",
  "fc00::/7",
  "fe80::/10",
]);

export interface ClientRequest {
  ip?: string;
  headers?: Record<string, string | string[] | undefined>;
  socket?: { remoteAddress?: string | null };
  raw?: { socket?: { remoteAddress?: string | null } };
}

export const canonicalIp = (value: string | undefined | null) => {
  const trimmed = isNonEmptyString(value) ? (value.trim().split("%")[0] ?? "") : "";
  const candidate = /^::ffff:(?<ipv4>\d{1,3}(?:\.\d{1,3}){3})$/iu.exec(trimmed)?.[1] ?? trimmed;
  const version = isIP(candidate);

  if (version === 4) {
    return candidate;
  }

  return version === 6 ? candidate.toLowerCase() : undefined;
};

const inList = (list: BlockList, value: string | undefined) => {
  const ip = canonicalIp(value);

  return ip !== undefined && list.check(ip, family(ip));
};

export const isCloudflareIp = (value: string | undefined) => inList(cloudflare, value);

export const isPublicIp = (value: string | undefined) =>
  canonicalIp(value) !== undefined && !inList(nonPublic, value);

const singleHeader = (value: HeaderValue) => {
  if (!Array.isArray(value)) {
    return value ?? undefined;
  }

  return value.length === 1 ? value[0] : undefined;
};

const throughCloudflare = (seen: string, connectingIp: HeaderValue) => {
  const client = canonicalIp(singleHeader(connectingIp));

  return client !== undefined && isCloudflareIp(seen) && isPublicIp(client) ? client : seen;
};

export const resolveClientAddress = (request: ClientRequest) => {
  const seen = canonicalIp(request.ip);

  return seen === undefined
    ? "unknown"
    : throughCloudflare(seen, request.headers?.["cf-connecting-ip"]);
};

export const isDirectLoopback = (request: ClientRequest) => {
  const peer = canonicalIp(request.socket?.remoteAddress ?? request.raw?.socket?.remoteAddress);

  return peer === "127.0.0.1" || peer === "::1";
};

export const visitorAddressFromProxy = (input: {
  socketAddress?: string | null;
  forwardedFor?: string | string[] | null;
  connectingIp?: string | string[] | null;
}) => {
  const socket = canonicalIp(input.socketAddress);

  if (socket === undefined) {
    return socket;
  }

  const forwarded = [input.forwardedFor ?? []]
    .flat()
    .flatMap((value) => value.split(","))
    .map((part) => canonicalIp(part))
    .filter((part) => part !== undefined);

  const chain = [...forwarded, socket];
  const seen = chain.findLast((ip, index) => index === 0 || !inList(trustedProxy, ip)) ?? socket;
  const resolved = throughCloudflare(seen, input.connectingIp);

  return isPublicIp(resolved) ? resolved : undefined;
};

export const forwardedPublicClient = (request: ClientRequest) => {
  const client = canonicalIp(singleHeader(request.headers?.[INTERNAL_CLIENT_HEADER]));

  return isPublicIp(client) ? client : undefined;
};

export const internalApiTokenMatches = (request: ClientRequest, expected: string | undefined) => {
  const token = Buffer.from(expected?.trim() ?? "");
  const provided = Buffer.from(singleHeader(request.headers?.[INTERNAL_API_HEADER])?.trim() ?? "");

  return token.length > 0 && provided.length === token.length && timingSafeEqual(provided, token);
};
