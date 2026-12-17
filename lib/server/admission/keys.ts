import "server-only";
import { createHmac } from "node:crypto";
import { isIP } from "node:net";

declare const trustedClient: unique symbol;
export type TrustedClient = string & { readonly [trustedClient]: true };

function canonicalIPv6(address: string) {
  const hostname = new URL(`http://[${address}]`).hostname.slice(1, -1);
  const [left, right] = hostname.split("::");
  const front = left ? left.split(":") : [];
  if (right === undefined) return front;
  const back = right ? right.split(":") : [];
  return [...front, ...Array<string>(8 - front.length - back.length).fill("0"), ...back];
}

/** Use only with the remote address obtained at a trusted network boundary. */
export function clientFromTrustedPeer(address: string | null | undefined): TrustedClient | null {
  if (!address || address.length > 45 || address.includes("%")) return null;
  if (isIP(address) === 4) return address as TrustedClient;
  if (isIP(address) !== 6) return null;
  const parts = canonicalIPv6(address);
  if (parts.slice(0, 5).every(part => part === "0") && parts[5] === "ffff") {
    const [a, b] = parts.slice(6).map(part => parseInt(part, 16));
    return [a >> 8, a & 255, b >> 8, b & 255].join(".") as TrustedClient;
  }
  return (parts.slice(0, 4).join(":") + "::/64") as TrustedClient;
}

/** This adapter requires owner-verified direct Vercel ingress before activation. */
export function clientFromVercel(request: Request): TrustedClient | null {
  if (process.env.VERCEL !== "1" || process.env.THINKSTEP_ADMISSION_PROXY !== "vercel-direct") return null;
  return clientFromTrustedPeer(request.headers.get("x-forwarded-for"));
}

export function admissionKey(secret: Uint8Array, prefix: string, scope: string, ...parts: string[]) {
  const digest = createHmac("sha256", secret).update(JSON.stringify(["thinkstep-admission-v1", scope, ...parts])).digest("base64url");
  return `${prefix}:${scope}:${digest}`;
}
