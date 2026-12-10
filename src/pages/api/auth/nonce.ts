// Langkah 1 login: server membuat pesan sekali pakai untuk ditandatangani.
import type { APIRoute } from 'astro';
import { randomBytes } from 'node:crypto';
import { NONCE_COOKIE, cookieOptions, hasSecret, json, seal } from '../../../lib/auth';

export const prerender = false;

export const GET: APIRoute = ({ url, cookies }) => {
  if (!hasSecret()) return json({ ok: false, error: 'AUTH_SECRET belum diatur di server.' }, 500);

  const message =
    `Masuk ke panel admin Akim Certificate.\n\n` +
    `Situs: ${url.host}\n` +
    `Kode: ${randomBytes(16).toString('hex')}\n` +
    `Waktu: ${new Date().toISOString()}\n\n` +
    `Tanda tangan ini gratis dan tidak mengirim transaksi.`;

  cookies.set(NONCE_COOKIE, seal('nonce', { message }, 300), cookieOptions(url, 300));
  return json({ ok: true, message });
};
