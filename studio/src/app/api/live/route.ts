import { randomBytes, randomInt } from "node:crypto";
import { networkInterfaces } from "node:os";

import { connection } from "next/server";

import { LIVE_TTL, liveStore } from "@/lib/server/live";

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const CODE = /^2\.[A-Za-z0-9_-]{10,4000000}$/;

/** Local network addresses — a phone can't open "localhost", but it can open the PC's IP. */
function lanHosts(req: Request): string[] {
  const host = new URL(req.url).hostname;
  if (!/^(localhost|127\.|\[::1\]|::1)/.test(host)) return [];
  const out: string[] = [];
  for (const list of Object.values(networkInterfaces())) {
    for (const a of list ?? []) if (a.family === "IPv4" && !a.internal) out.push(a.address);
  }
  // Home/office Wi-Fi ranges first (100.64/10 is usually a VPN such as Tailscale).
  const rank = (ip: string) => (/^192\.168\./.test(ip) ? 0 : /^10\./.test(ip) ? 1 : /^172\.(1[6-9]|2\d|3[01])\./.test(ip) ? 2 : 3);
  return out.sort((a, b) => rank(a) - rank(b));
}

/** Is live sync shared between servers (KV) and which LAN addresses the studio has. */
export async function GET(req: Request) {
  await connection();
  return Response.json({ shared: liveStore().shared, lan: lanHosts(req) });
}

/** Starts a live session with the encoded project → {id, token}. */
export async function POST(req: Request) {
  await connection();
  const body = await req.text();
  if (!CODE.test(body)) return Response.json({ error: "Invalid project" }, { status: body.length > 4000000 ? 413 : 400 });
  const store = liveStore();
  let id = "";
  for (let i = 0; i < 6; i++) id += ALPHABET[randomInt(ALPHABET.length)];
  const token = randomBytes(18).toString("base64url");
  const v = Date.now().toString(36);
  const ok = (await store.set(`live:${id}:tok`, token, LIVE_TTL)) && (await store.set(`live:${id}:code`, body, LIVE_TTL)) && (await store.set(`live:${id}:v`, v, LIVE_TTL));
  if (!ok) return Response.json({ error: "Could not start the live session" }, { status: 502 });
  return Response.json({ id, token, v, lan: lanHosts(req) });
}
