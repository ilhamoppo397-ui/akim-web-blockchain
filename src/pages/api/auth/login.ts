// Langkah 2 login: periksa tanda tangan, lalu buat sesi.
import type { APIRoute } from 'astro';
import { ethers } from 'ethers';
import {
  NONCE_COOKIE, SESSION_COOKIE, SESSION_SECONDS,
  cookieOptions, isAdmin, json, open, seal,
} from '../../../lib/auth';

export const prerender = false;

export const POST: APIRoute = async ({ request, url, cookies }) => {
  const nonce = open<{ message: string }>('nonce', cookies.get(NONCE_COOKIE)?.value);
  if (!nonce) return json({ ok: false, error: 'Permintaan login kedaluwarsa. Coba lagi.' }, 400);
  cookies.delete(NONCE_COOKIE, { path: '/' });

  let address: string;
  try {
    const { signature } = await request.json();
    address = ethers.verifyMessage(nonce.message, String(signature));
  } catch {
    return json({ ok: false, error: 'Tanda tangan tidak valid.' }, 400);
  }

  try {
    if (!(await isAdmin(address))) {
      return json({ ok: false, error: 'Wallet ini bukan pemilik kontrak, jadi tidak boleh masuk.' }, 403);
    }
  } catch (e) {
    console.error('Gagal memeriksa pemilik kontrak:', e);
    return json({ ok: false, error: 'Server tidak bisa memeriksa pemilik kontrak. Coba lagi.' }, 502);
  }

  cookies.set(SESSION_COOKIE, seal('session', { address }, SESSION_SECONDS), cookieOptions(url, SESSION_SECONDS));
  return json({ ok: true, address });
};
