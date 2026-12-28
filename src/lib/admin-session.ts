/** Akhiri sesi di server juga. Menghapus localStorage saja membuat cookie admin tetap berlaku. */
export async function logout(): Promise<void> {
  try {
    await fetch('/api/auth/logout', { method: 'POST', headers: { 'content-type': 'application/json' } });
  } catch {
    if (!confirm('Server tidak bisa dihubungi, jadi sesi belum berakhir di server. Tetap keluar dari layar ini?')) return;
  }
  localStorage.removeItem('admin_wallet');
  localStorage.removeItem('admin_connected_at');
  window.location.href = '/admin/login';
}
