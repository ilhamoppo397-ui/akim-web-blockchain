// Sesi admin yang diperiksa di server. Jangan diimpor dari kode browser.
import { createHmac, timingSafeEqual } from 'node:crypto';
import { ethers } from 'ethers';
import { BLOCKCHAIN_CONFIG, CERTIFICATE_ABI } from './blockchain';

export const SESSION_COOKIE = 'akim_session';
export const NONCE_COOKIE = 'akim_nonce';
export const SESSION_SECONDS = 8 * 60 * 60; // 8 jam

function env(name: 'AUTH_SECRET' | 'ADMIN_WALLET'): string {
  const fromBuild =
    name === 'AUTH_SECRET' ? import.meta.env.AUTH_SECRET : import.meta.env.ADMIN_WALLET;
  return String(process.env[name] || fromBuild || '').trim();
}

export function hasSecret(): boolean {
  return env('AUTH_SECRET').length >= 32;
}

function hmac(text: string): Buffer {
  return createHmac('sha256', env('AUTH_SECRET')).update(text).digest();
}

/** Token bertanda tangan: isi.tandaTangan. "kind" mencegah token dipakai untuk hal lain. */
export function seal(kind: string, data: object, seconds: number): string {
  const body = Buffer.from(JSON.stringify({ ...data, kind, exp: Date.now() + seconds * 1000 })).toString('base64url');
  return `${body}.${hmac(body).toString('base64url')}`;
}

export function open<T = any>(kind: string, token: string | undefined): T | null {
  if (!token || !hasSecret()) return null;
  const [body, signature] = token.split('.');
  if (!body || !signature) return null;
  const given = Buffer.from(signature, 'base64url');
  const expected = hmac(body);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  try {
    const data = JSON.parse(Buffer.from(body, 'base64url').toString());
    return data.kind === kind && data.exp > Date.now() ? data : null;
  } catch {
    return null;
  }
}

/** Wallet yang boleh masuk: ADMIN_WALLET di .env, atau pemilik kontrak. */
export async function isAdmin(address: string): Promise<boolean> {
  const wanted = address.toLowerCase();
  const listed = env('ADMIN_WALLET');
  if (listed) {
    return listed.split(',').some((a) => a.trim().toLowerCase() === wanted);
  }

  let lastError: unknown;
  for (const url of [BLOCKCHAIN_CONFIG.rpcUrl, ...(BLOCKCHAIN_CONFIG.fallbackRpcUrls || [])]) {
    const provider = new ethers.JsonRpcProvider(url, BLOCKCHAIN_CONFIG.chainId, { staticNetwork: true });
    try {
      const contract = new ethers.Contract(BLOCKCHAIN_CONFIG.contractAddress, CERTIFICATE_ABI, provider);
      const owner: string = await Promise.race([
        contract.getOwner(),
        new Promise<never>((_, reject) => setTimeout(() => reject(new Error('timeout')), 6000)),
      ]);
      return owner.toLowerCase() === wanted;
    } catch (e) {
      lastError = e;
    } finally {
      provider.destroy();
    }
  }
  throw lastError || new Error('RPC tidak bisa dihubungi');
}

export function cookieOptions(url: URL, maxAge: number) {
  return { httpOnly: true, secure: url.protocol === 'https:', sameSite: 'lax' as const, path: '/', maxAge };
}

export function json(body: object, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
  });
}
