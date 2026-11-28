export function shortenAddress(addr: string) {
  if (!addr) return '—';
  if (addr.length <= 12) return addr;
  return addr.slice(0, 8) + '...' + addr.slice(-4);
}

export function timeAgo(date: Date | number) {
  const d = typeof date === 'number' ? new Date(date) : date;
  const diffSec = Math.floor((Date.now() - d.getTime()) / 1000);
  if (diffSec < 10) return 'just now';
  if (diffSec < 60) return `${diffSec} secs ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin === 1) return '1 min ago';
  return `${diffMin} mins ago`;
}