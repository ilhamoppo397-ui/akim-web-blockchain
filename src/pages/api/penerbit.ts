// GET ?sertifikat=ID : publik, dipakai saat membuat PDF. Hanya untuk ID yang tercatat di blockchain.
// GET (semua), POST, DELETE : hanya admin yang sudah login
import type { APIRoute } from 'astro';
import { SESSION_COOKIE, json, open } from '../../lib/auth';
import { verifyCertificate } from '../../lib/blockchain';
import { databaseReady, deletePenerbit, findPenerbitPada, listPenerbit, savePenerbit } from '../../lib/penerbit-db';

const MAX_IMAGE = 400_000; // karakter base64, kira-kira 300 KB
const IMAGE = /^data:image\/(png|jpeg);base64,[A-Za-z0-9+/]+=*$/;

const notReady = () => json({ ok: false, error: 'Database belum disambungkan.' }, 503);
const forbidden = () => json({ ok: false, error: 'Silakan login sebagai admin.' }, 401);

function failed(e: unknown) {
  console.error('penerbit:', e);
  return json({ ok: false, error: 'Database tidak bisa dihubungi.' }, 502);
}

export const GET: APIRoute = async ({ url, cookies }) => {
  if (!databaseReady()) return notReady();
  const id = url.searchParams.get('sertifikat')?.trim();
  try {
    if (id) {
      if (id.length > 64 || !/^[\w-]+$/.test(id)) return json({ ok: false, error: 'Sertifikat tidak ditemukan.' }, 404);
      const cert = await verifyCertificate(id);
      if (!cert.success || !cert.data) {
        // Bedakan "tidak ada" dengan "jaringan gagal dibaca"
        return cert.error === 'Certificate tidak ditemukan di blockchain.'
          ? json({ ok: false, error: 'Sertifikat tidak ditemukan.' }, 404)
          : json({ ok: false, error: 'Blockchain tidak bisa dibaca.' }, 502);
      }
      return json({ ok: true, data: await findPenerbitPada(cert.data.issuer.trim(), cert.data.issuedAt) });
    }
    if (!open('session', cookies.get(SESSION_COOKIE)?.value)) return forbidden();
    return json({ ok: true, data: await listPenerbit() });
  } catch (e) {
    return failed(e);
  }
};

export const POST: APIRoute = async ({ request, cookies }) => {
  if (!open('session', cookies.get(SESSION_COOKIE)?.value)) return forbidden();
  if (!databaseReady()) return notReady();
  if (!request.headers.get('content-type')?.startsWith('application/json')) {
    return json({ ok: false, error: 'Format data salah.' }, 415);
  }

  let body: any;
  try { body = await request.json(); } catch { return json({ ok: false, error: 'Format data salah.' }, 400); }

  const text = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
  const item = {
    nama: text(body?.nama),
    penanda_tangan: text(body?.penanda_tangan),
    jabatan: text(body?.jabatan),
    logo: text(body?.logo),
    tanda_tangan: text(body?.tanda_tangan),
  };

  if (!item.nama || item.nama.length > 80) return json({ ok: false, error: 'Nama lembaga wajib diisi (maks. 80 huruf).' }, 400);
  if (item.penanda_tangan.length > 80 || item.jabatan.length > 80) return json({ ok: false, error: 'Nama atau jabatan terlalu panjang.' }, 400);
  for (const image of [item.logo, item.tanda_tangan]) {
    if (image && (image.length > MAX_IMAGE || !IMAGE.test(image))) {
      return json({ ok: false, error: 'Gambar harus PNG atau JPG dan tidak terlalu besar.' }, 400);
    }
  }

  try {
    await savePenerbit(item, body?.perbaikan === true);
    return json({ ok: true });
  } catch (e) {
    return failed(e);
  }
};

export const DELETE: APIRoute = async ({ url, cookies }) => {
  if (!open('session', cookies.get(SESSION_COOKIE)?.value)) return forbidden();
  if (!databaseReady()) return notReady();
  const nama = url.searchParams.get('nama')?.trim();
  if (!nama) return json({ ok: false, error: 'Nama wajib diisi.' }, 400);
  try {
    await deletePenerbit(nama);
    return json({ ok: true });
  } catch (e) {
    return failed(e);
  }
};
