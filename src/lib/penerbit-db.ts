// Data pelanggan di Supabase. Hanya untuk server, jangan diimpor dari kode browser.
export interface Penerbit {
  nama: string;
  penanda_tangan: string;
  jabatan: string;
  logo: string;
  tanda_tangan: string;
}

const FIELDS = 'nama,penanda_tangan,jabatan,logo,tanda_tangan';

function env() {
  const url = String(process.env.SUPABASE_URL || import.meta.env.SUPABASE_URL || '')
    .trim()
    .replace(/\/rest\/v1\/?$/, '')
    .replace(/\/+$/, '');
  const key = String(process.env.SUPABASE_SECRET_KEY || import.meta.env.SUPABASE_SECRET_KEY || '').trim();
  return { url, key };
}

export function databaseReady(): boolean {
  const { url, key } = env();
  return Boolean(url && key);
}

async function request(path: string, query: Record<string, string>, init: RequestInit = {}): Promise<any> {
  const { url, key } = env();
  const headers: Record<string, string> = { apikey: key, 'content-type': 'application/json' };
  // Kunci lama (service_role) berbentuk JWT dan juga butuh Authorization
  if (key.startsWith('eyJ')) headers.authorization = `Bearer ${key}`;

  const res = await fetch(`${url}/rest/v1/${path}?${new URLSearchParams(query)}`, {
    ...init,
    headers: { ...headers, ...(init.headers as Record<string, string>) },
    signal: AbortSignal.timeout(8000),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`Database ${res.status}: ${text.slice(0, 200)}`);
  return text ? JSON.parse(text) : null;
}

/**
 * Data penerbit yang berlaku saat sertifikat diterbitkan (issuedAt dalam detik).
 * Kalau penerbit baru didaftarkan setelah sertifikat terbit, dipakai versi pertamanya.
 */
export async function findPenerbitPada(nama: string, issuedAt: number): Promise<Penerbit | null> {
  const base = { select: FIELDS, nama: `eq.${nama}`, limit: '1' };
  const waktu = new Date(issuedAt * 1000).toISOString();
  const berlaku = await request('penerbit_arsip', { ...base, berlaku_sejak: `lte.${waktu}`, order: 'berlaku_sejak.desc,id.desc' });
  if (berlaku?.[0]) return berlaku[0];
  const pertama = await request('penerbit_arsip', { ...base, order: 'berlaku_sejak.asc,id.asc' });
  return pertama?.[0] || null;
}

export async function listPenerbit(): Promise<Penerbit[]> {
  return (await request('penerbit', { select: FIELDS, order: 'nama.asc', limit: '200' })) || [];
}

/** Simpan lewat fungsi database (supabase/arsip-penerbit.sql) supaya arsipnya selalu ikut tersimpan. */
export async function savePenerbit(item: Penerbit, perbaikan = false): Promise<void> {
  await request('rpc/simpan_penerbit', {}, {
    method: 'POST',
    body: JSON.stringify({
      p_nama: item.nama,
      p_penanda_tangan: item.penanda_tangan,
      p_jabatan: item.jabatan,
      p_logo: item.logo,
      p_tanda_tangan: item.tanda_tangan,
      p_perbaikan: perbaikan,
    }),
  });
}

export async function deletePenerbit(nama: string): Promise<void> {
  // Arsip sengaja tidak dihapus: PDF sertifikat lama masih membutuhkannya
  await request('penerbit', { nama: `eq.${nama}` }, { method: 'DELETE' });
}
