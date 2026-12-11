// Saran nama pelanggan di kolom Penerbit (halaman admin)
export async function suggestPenerbit(inputId: string): Promise<void> {
  const input = document.getElementById(inputId) as HTMLInputElement | null;
  if (!input) return;
  try {
    const body = await (await fetch('/api/penerbit', { cache: 'no-store' })).json();
    if (!body.ok || !body.data.length) return;
    const list = document.createElement('datalist');
    list.id = `${inputId}-saran`;
    for (const item of body.data) list.appendChild(new Option(item.nama));
    document.body.appendChild(list);
    input.setAttribute('list', list.id);
  } catch {
    // Database belum ada: kolom tetap bisa diketik manual
  }
}
