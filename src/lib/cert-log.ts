// Riwayat terbit dan cabut dari blockchain, dipakai Dashboard, Aktivitas, dan Laporan.
import { ethers } from 'ethers';
import { CERTIFICATE_ABI } from './blockchain';

export interface CertEvent {
  kind: 'terbit' | 'cabut';
  /** Sidik (hash) dari ID sertifikat */
  key: string;
  /** ID asli, kalau sudah pernah dibaca di Daftar Sertifikat */
  certId: string;
  recipient: string;
  type: string;
  time: number;
  block: number;
  tx: string;
}

interface ApiLog {
  blockNumber: number;
  timeStamp: number;
  txHash: string;
  logIndex: number;
  topics: string[];
  data: string;
}

/** Semua kejadian, terbaru lebih dulu. */
export async function loadEvents(): Promise<CertEvent[]> {
  const res = await fetch('/api/certificates', { headers: { accept: 'application/json' } });
  const body = await res.json();
  if (!body.ok) throw new Error(body.error || 'Data blockchain tidak bisa dimuat');

  const iface = new ethers.Interface(CERTIFICATE_ABI);
  const byKey = new Map<string, CertEvent>();
  const toEvent = (log: ApiLog, kind: CertEvent['kind']): CertEvent => {
    const key = log.topics[1] || '';
    const known = byKey.get(key);
    let recipient = known?.recipient || '—';
    let type = known?.type || '—';
    if (kind === 'terbit') {
      try {
        const args = iface.parseLog({ topics: log.topics, data: log.data })?.args;
        recipient = String(args?.recipientName || '—');
        type = String(args?.certificateType || '—');
      } catch {}
    }
    return {
      kind, key, recipient, type,
      certId: localStorage.getItem('akim_cert_id_' + key) || '',
      time: Number(log.timeStamp),
      block: Number(log.blockNumber),
      tx: log.txHash,
    };
  };

  const issued = (body.issued || []).map((log: ApiLog) => {
    const event = toEvent(log, 'terbit');
    byKey.set(event.key, event);
    return event;
  });
  const revoked = (body.revoked || []).map((log: ApiLog) => toEvent(log, 'cabut'));
  return [...issued, ...revoked].sort((a, b) => b.time - a.time || b.block - a.block);
}

/** Tanggal WIB berbentuk 2027-01-15, supaya batas bulan sama di perangkat mana pun. */
export function dayOf(time: number): string {
  return new Date(time * 1000).toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' });
}

export function showDate(time: number, withTime = false): string {
  return new Date(time * 1000).toLocaleString('id-ID', {
    day: 'numeric', month: 'short', year: 'numeric',
    ...(withTime ? { hour: '2-digit', minute: '2-digit' } : {}),
    timeZone: 'Asia/Jakarta',
  });
}

export function monthName(month: string, style: 'short' | 'long' = 'long'): string {
  const [y, m] = month.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, 15)).toLocaleDateString('id-ID', {
    month: style, ...(style === 'long' ? { year: 'numeric' } : {}), timeZone: 'UTC',
  });
}

/** Unduh CSV. Sel yang diawali = + - @ diberi tanda kutip supaya tidak dijalankan Excel. */
export function downloadCsv(name: string, rows: (string | number)[][]): void {
  const cell = (v: string | number) => {
    const text = String(v);
    return `"${(/^[=+\-@]/.test(text) ? "'" + text : text).replace(/"/g, '""')}"`;
  };
  const csv = '\ufeff' + rows.map((r) => r.map(cell).join(',')).join('\n');
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60000);
}
