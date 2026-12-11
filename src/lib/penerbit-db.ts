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

async function request(query: Record<string, string>, init: RequestInit = {}): Promise<any> {
  const { url, key } = env();
  const headers: Record<string, string> = { apikey: key, 'content-type': 'application/json' };
  // Kunci lama (service_role) berbentuk JWT dan juga butuh Authorization
  if (key.startsWith('eyJ')) headers.authorization = `Bearer ${key}`;

  const res = await fetch(`${url}/rest/v1/penerbit?${new URLSearchParams(query)}`, {
    ...init,
    headers: { ...headers, ...(init.headers as Record<string, string>) },
    signal: AbortSignal.timeout(8000),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`Database ${res.status}: ${text.slice(0, 200)}`);
  return text ? JSON.parse(text) : null;
}

export async function findPenerbit(nama: string): Promise<Penerbit | null> {
  const rows = await request({ select: FIELDS, nama: `eq.${nama}`, limit: '1' });
  return rows?.[0] || null;
}

export async function listPenerbit(): Promise<Penerbit[]> {
  return (await request({ select: FIELDS, order: 'nama.asc', limit: '200' })) || [];
}

export async function savePenerbit(item: Penerbit): Promise<void> {
  await request(
    { on_conflict: 'nama' },
    {
      method: 'POST',
      headers: { prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify({ ...item, updated_at: new Date().toISOString() }),
    }
  );
}

export async function deletePenerbit(nama: string): Promise<void> {
  await request({ nama: `eq.${nama}` }, { method: 'DELETE' });
}
