import { jsPDF } from 'jspdf';
import QRCode from 'qrcode';
import { BLOCKCHAIN_CONFIG, configFor } from './blockchain';
import { NETWORKS } from './networks';

// ============================================
// TYPES
// ============================================

export interface CertificatePDFData {
  certificateId: string;
  recipientName: string;
  certificateType: string;
  issuer: string;
  issuedAt: number;
  certificateHash: string;
  revoked: boolean;
}

export interface CertificatePDFOptions {
  txHash?: string | null;
  verifyUrl?: string;
  onProgress?: (stage: string) => void;
  /** Jaringan tempat sertifikat tercatat, kalau berbeda dari jaringan aktif */
  chainId?: number;
  /** Kembalikan PDF sebagai Blob (untuk Download Semua), bukan langsung diunduh */
  returnBlob?: boolean;
}

// ============================================
// HELPERS
// ============================================

const TEKS = '#141a2b';
const REDUP = '#5a6378';
const AKSEN_BAWAAN = '#1f4fd8';
const PT = 0.3528; // 1 pt dalam mm

function sanitizeFileName(name: string): string {
  return name
    .replace(/[^a-zA-Z0-9-_]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

function validateCert(cert: CertificatePDFData): void {
  if (!cert.certificateId) throw new Error('certificateId wajib diisi');
  if (!cert.recipientName) throw new Error('recipientName wajib diisi');
  if (!cert.issuer) throw new Error('issuer wajib diisi');
  if (!cert.certificateType) throw new Error('certificateType wajib diisi');
}

function toDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

/** Muat gambar opsional dari folder public/. Kalau file tidak ada, hasilnya ''. */
async function loadOptionalImage(path: string): Promise<string> {
  try {
    const res = await fetch(path, { cache: 'no-store' });
    if (!res.ok || !res.headers.get('content-type')?.startsWith('image/')) return '';
    return await toDataUrl(await res.blob());
  } catch {
    return '';
  }
}

interface Profil {
  penanda_tangan: string;
  jabatan: string;
  logo: string;
  tanda_tangan: string;
}

/** Data pelanggan berdasarkan nama penerbit. Kalau tidak ada, hasilnya null. */
// strict: lempar error kalau data pelanggan gagal dimuat, supaya tidak tercetak tanpa logo
async function loadProfil(issuer: string, strict = false): Promise<Profil | null> {
  try {
    const res = await fetch(`/api/penerbit?nama=${encodeURIComponent(issuer.trim())}`, {
      cache: 'no-store',
      signal: AbortSignal.timeout(8000),
    });
    const body = await res.json();
    // 503: database memang belum disambungkan
    if (!body.ok && res.status !== 503) throw new Error(body.error || 'Data pelanggan gagal dimuat');
    return body.ok && body.data ? body.data : null;
  } catch (err) {
    if (strict) throw err;
    return null;
  }
}

// ============================================
// FONT (public/fonts, lisensi OFL)
// ============================================

type Gaya = 'biasa' | 'semi' | 'tebal';
const FONTS: Record<Gaya, string> = {
  biasa: 'InterDisplay-Regular.ttf',
  semi: 'InterDisplay-SemiBold.ttf',
  tebal: 'InterDisplay-Bold.ttf',
};
// Huruf yang ada di file font. Huruf lain (Arab, Mandarin, dll.) digambar lewat canvas.
const ADA_DI_FONT = /^[\u0020-\u007e\u00a0-\u017f\u0218-\u021b\u02bb\u02bc\u1e00-\u1eff\u2010-\u2026\u20ac\u2122]*$/;

let fontData: Promise<Record<Gaya, string>> | null = null;

function loadFonts(): Promise<Record<Gaya, string>> {
  fontData ??= Promise.all(
    (Object.keys(FONTS) as Gaya[]).map(async (gaya) => {
      const res = await fetch(`/fonts/${FONTS[gaya]}`);
      if (!res.ok) throw new Error(`Font ${FONTS[gaya]} tidak ditemukan`);
      return [gaya, (await toDataUrl(await res.blob())).split(',')[1]] as const;
    })
  ).then((list) => Object.fromEntries(list) as Record<Gaya, string>);
  fontData.catch(() => { fontData = null; }); // boleh dicoba lagi nanti
  return fontData;
}

// ============================================
// WARNA DARI LOGO
// ============================================

/** Warna utama logo, digelapkan sampai terbaca di kertas putih. */
async function warnaLogo(src: string): Promise<string> {
  if (!src) return AKSEN_BAWAAN;
  try {
    const img = new Image();
    img.src = src;
    await img.decode();
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 48;
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
    ctx.drawImage(img, 0, 0, 48, 48);
    const px = ctx.getImageData(0, 0, 48, 48).data;

    // Kelompokkan piksel berwarna menurut rona (12 kelompok), abaikan hitam, putih, abu-abu
    const groups = Array.from({ length: 12 }, () => [0, 0, 0, 0]);
    for (let i = 0; i < px.length; i += 4) {
      const [r, g, b] = [px[i], px[i + 1], px[i + 2]];
      const max = Math.max(r, g, b);
      const diff = max - Math.min(r, g, b);
      if (px[i + 3] < 128 || diff < 50) continue;
      const hue = max === r ? ((g - b) / diff + 6) % 6 : max === g ? (b - r) / diff + 2 : (r - g) / diff + 4;
      const group = groups[Math.floor(hue * 2) % 12];
      group[0] += r; group[1] += g; group[2] += b; group[3] += 1;
    }
    const best = groups.reduce((a, b) => (b[3] > a[3] ? b : a));
    if (best[3] < 40) return AKSEN_BAWAAN;

    let rgb = best.slice(0, 3).map((v) => v / best[3]);
    const terang = () => {
      const [r, g, b] = rgb.map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    while (1.05 / (terang() + 0.05) < 5) rgb = rgb.map((v) => v * 0.94);
    return '#' + rgb.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
  } catch {
    return AKSEN_BAWAAN;
  }
}

/** Campur warna dengan putih. bagian 1 = warna penuh. */
function muda(hex: string, bagian: number): string {
  return '#' + [1, 3, 5]
    .map((i) => Math.round(255 - (255 - parseInt(hex.slice(i, i + 2), 16)) * bagian).toString(16).padStart(2, '0'))
    .join('');
}

// ============================================
// GAMBAR KE PDF (satuan mm, A4 mendatar 297 x 210)
// ============================================

interface Tulisan {
  size: number; // pt
  gaya?: Gaya;
  warna?: string;
  align?: 'left' | 'right';
}

class Halaman {
  constructor(private pdf: jsPDF, private punyaFont: boolean) {}

  private pakai(gaya: Gaya, size: number) {
    if (this.punyaFont) this.pdf.setFont(`Inter-${gaya}`, 'normal');
    else this.pdf.setFont('helvetica', gaya === 'biasa' ? 'normal' : 'bold');
    this.pdf.setFontSize(size);
  }

  private kanvas(text: string, gaya: Gaya, warna: string) {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d')!;
    const font = `${gaya === 'biasa' ? 400 : 700} 160px "Helvetica Neue", Arial, sans-serif`;
    ctx.font = font;
    canvas.width = Math.ceil(ctx.measureText(text).width) + 8;
    canvas.height = 256;
    ctx.font = font;
    ctx.fillStyle = warna;
    ctx.fillText(text, 0, 176);
    return canvas;
  }

  lebar(text: string, size: number, gaya: Gaya = 'biasa'): number {
    if (!ADA_DI_FONT.test(text)) return (this.kanvas(text, gaya, TEKS).width / 160) * size * PT;
    this.pakai(gaya, size);
    return this.pdf.getTextWidth(text);
  }

  /** Ukuran huruf terbesar yang masih muat di lebar maks */
  pas(text: string, maks: number, size: number, min: number, gaya: Gaya): number {
    while (size > min && this.lebar(text, size, gaya) > maks) size -= 1;
    return size;
  }

  /** Pecah teks per kata supaya muat di lebar maks */
  baris(text: string, maks: number, size: number, gaya: Gaya = 'biasa'): string[] {
    const hasil: string[] = [];
    let kini = '';
    for (const kata of text.trim().split(/\s+/)) {
      const coba = kini ? `${kini} ${kata}` : kata;
      if (kini && this.lebar(coba, size, gaya) > maks) {
        hasil.push(kini);
        kini = kata;
      } else kini = coba;
    }
    return [...hasil, kini];
  }

  /** y adalah garis dasar huruf */
  tulis(text: string, x: number, y: number, { size, gaya = 'biasa', warna = TEKS, align = 'left' }: Tulisan) {
    if (!ADA_DI_FONT.test(text)) {
      const canvas = this.kanvas(text, gaya, warna);
      const skala = (size * PT) / 160;
      const w = canvas.width * skala;
      this.pdf.addImage(canvas.toDataURL('image/png'), 'PNG', align === 'right' ? x - w : x, y - 176 * skala, w, canvas.height * skala);
      return;
    }
    this.pakai(gaya, size);
    this.pdf.setTextColor(warna);
    this.pdf.text(text, x, y, { align });
  }

  /** Gambar tanpa mengubah perbandingan ukurannya. Mengembalikan lebar yang terpakai. */
  gambar(src: string, x: number, bawah: number, maksW: number, maksH: number): number {
    const { width, height } = this.pdf.getImageProperties(src);
    const skala = Math.min(maksW / width, maksH / height);
    const [w, h] = [width * skala, height * skala];
    this.pdf.addImage(src, src.startsWith('data:image/jpeg') ? 'JPEG' : 'PNG', x, bawah - h, w, h);
    return w;
  }

  /** Hiasan garis yang bentuknya ditentukan oleh ID. Bukan bukti keaslian. */
  pola(id: string, warna: string) {
    let h = 2166136261;
    for (const c of id) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
    const n = 7 + (h % 6);
    const m = n * 2 + 1 + ((h >>> 4) % 4);
    const a = 0.12 + ((h >>> 8) % 8) / 100;

    this.pdf.setLineWidth(0.15);
    for (let i = 0; i < 34; i++) {
      const f = i * 0.085;
      const titik = Array.from({ length: 540 }, (_, j) => {
        const t = (j / 540) * 2 * Math.PI;
        const r = (28 + i * 1.4) * 0.95 * (1 + a * Math.sin(n * t + f) + 0.045 * Math.sin(m * t - f * 2));
        return [264 + r * Math.cos(t), 47 + r * Math.sin(t)];
      });
      this.pdf.setDrawColor(muda(warna, 0.3 + 0.5 * (1 - i / 34)));
      this.pdf.lines(
        titik.slice(1).map(([x, y], j) => [x - titik[j][0], y - titik[j][1]]),
        titik[0][0], titik[0][1], [1, 1], 'S', true
      );
    }
  }

  qr(isi: string, x: number, y: number, sisi: number) {
    const { size, data } = QRCode.create(isi, { errorCorrectionLevel: 'M' }).modules;
    const u = sisi / size;
    this.pdf.setFillColor(TEKS);
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (!data[r * size + c]) continue;
        let n = 1;
        while (c + n < size && data[r * size + c + n]) n++;
        // Sedikit tumpang tindih supaya tidak ada celah putih antar baris
        this.pdf.rect(x + c * u, y + r * u, n * u, u + 0.02, 'F');
        c += n;
      }
    }
  }
}

// ============================================
// MAIN
// ============================================

export async function generateCertificatePDF(
  cert: CertificatePDFData,
  options: CertificatePDFOptions = {}
): Promise<Blob | void> {
  const { onProgress } = options;
  validateCert(cert);

  // Base URL — bisa override via env
  const BASE_URL =
    (import.meta as any).env?.PUBLIC_VERIFY_BASE_URL ||
    'https://certificate.akim.web.id';
  const verificationUrl =
    options.verifyUrl ||
    `${BASE_URL}/certificate/verify?id=${encodeURIComponent(cert.certificateId)}`;

  onProgress?.('Memuat data penerbit...');
  // Penerbit terdaftar di Pelanggan: pakai logo dan tanda tangan miliknya saja.
  // Selain itu: gambar opsional public/tanda-tangan.png dan public/logo-lembaga.png
  const profil = await loadProfil(cert.issuer, options.returnBlob);
  const [logo, tandaTangan] = profil
    ? [profil.logo || '', profil.tanda_tangan || '']
    : await Promise.all([loadOptionalImage('/logo-lembaga.png'), loadOptionalImage('/tanda-tangan.png')]);
  const namaTtd = profil?.penanda_tangan || cert.issuer;
  const jabatanTtd = profil?.jabatan
    ? profil.penanda_tangan ? `${profil.jabatan}, ${cert.issuer}` : profil.jabatan
    : profil?.penanda_tangan ? cert.issuer : 'Penerbit sertifikat';

  const [aksen, fonts] = await Promise.all([
    warnaLogo(logo),
    loadFonts().catch((e) => {
      console.warn('Font sertifikat tidak dimuat, memakai Helvetica:', e);
      return null;
    }),
  ]);

  const chainId = options.chainId || BLOCKCHAIN_CONFIG.chainId;
  const network = NETWORKS.find((n) => n.chainId === chainId) || NETWORKS[0];
  const networkLabel = chainId === 11155111 ? `Ethereum ${network.label}` : network.label;
  const tanggal = new Date(cert.issuedAt * 1000).toLocaleDateString('id-ID', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    timeZone: 'Asia/Jakarta', // supaya tanggal sama di perangkat mana pun
  });
  // Alamat yang dicetak harus sama dengan isi QR
  let host = 'certificate.akim.web.id';
  try { host = new URL(verificationUrl).host; } catch {}

  try {
    onProgress?.('Menyusun sertifikat...');
    const pdf = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4', compress: true });
    pdf.setProperties({
      title: `Sertifikat ${cert.certificateId}`,
      subject: cert.certificateType,
      author: cert.issuer,
      creator: 'AKIM Certificate System',
      keywords: 'sertifikat, blockchain, akim',
    });
    if (fonts) {
      for (const gaya of Object.keys(FONTS) as Gaya[]) {
        pdf.addFileToVFS(FONTS[gaya], fonts[gaya]);
        pdf.addFont(FONTS[gaya], `Inter-${gaya}`, 'normal');
      }
    }

    const hal = new Halaman(pdf, Boolean(fonts));
    hal.pola(cert.certificateId, aksen);

    // Lembaga
    let x = 20;
    if (logo) {
      x += hal.gambar(logo, 20, 34, 55, 16) + 4;
    } else {
      pdf.setFillColor(aksen);
      pdf.circle(26.5, 24.5, 6.5, 'F');
      const huruf = cert.issuer.trim()[0].toUpperCase();
      hal.tulis(huruf, 26.5 - hal.lebar(huruf, 16, 'tebal') / 2, 26.6, { size: 16, gaya: 'tebal', warna: '#ffffff' });
      x += 17;
    }
    const lembaga = hal.baris(cert.issuer, 90, 13, 'semi').slice(0, 2);
    lembaga.forEach((teks, i) =>
      hal.tulis(teks, x, (logo ? 27.6 : 26.1) - (lembaga.length - 1) * 2.8 + i * 5.6, { size: 13, gaya: 'semi' })
    );

    // Isi
    hal.tulis('Sertifikat', 20, 57, { size: 19, gaya: 'semi', warna: aksen });
    hal.tulis('Diberikan kepada', 20, 76, { size: 12, warna: REDUP });
    const nama = cert.recipientName.trim();
    const ukuranNama = hal.pas(nama, 160, 48, 15, 'tebal');
    let y = 80 + ukuranNama * PT * 0.8;
    hal.tulis(nama, 20, y, { size: ukuranNama, gaya: 'tebal' });
    y += 13;
    hal.tulis('untuk', 20, y, { size: 12, warna: REDUP });
    let ukuranAcara = 20;
    let acara = hal.baris(cert.certificateType, 165, ukuranAcara, 'semi');
    while (acara.length > 2 && ukuranAcara > 13) acara = hal.baris(cert.certificateType, 165, --ukuranAcara, 'semi');
    y += 9;
    for (const teks of acara) {
      hal.tulis(teks, 20, y, { size: ukuranAcara, gaya: 'semi' });
      y += ukuranAcara * PT * 1.25;
    }
    hal.tulis(`Diterbitkan pada ${tanggal}`, 20, y, { size: 12, warna: REDUP });

    // Tanda tangan
    if (tandaTangan) hal.gambar(tandaTangan, 20, 173, 55, 20);
    pdf.setDrawColor(TEKS);
    pdf.setLineWidth(0.3);
    pdf.line(20, 174.5, 95, 174.5);
    hal.tulis(namaTtd, 20, 180.5, { size: hal.pas(namaTtd, 105, 12, 9, 'semi'), gaya: 'semi' });
    hal.baris(jabatanTtd, 105, 10.5).slice(0, 2).forEach((teks, i) =>
      hal.tulis(teks, 20, 185.8 + i * 4.8, { size: 10.5, warna: REDUP })
    );

    // Verifikasi. Status "VALID" sengaja tidak dicetak: sertifikat bisa dicabut setelah PDF diunduh.
    hal.qr(verificationUrl, 246, 161, 31);
    hal.tulis('Pindai untuk cek keaslian', 240, 175.5, { size: 11.5, gaya: 'semi', align: 'right' });
    [`ID: ${cert.certificateId}`, `Tercatat di ${networkLabel}`, host].forEach((teks, i) =>
      hal.tulis(teks, 240, 181 + i * 5.2, { size: 10, warna: REDUP, align: 'right' })
    );

    // Bukti blockchain, ditulis lengkap supaya bisa dicari di explorer
    const bukti = [`Kontrak: ${configFor(chainId).contractAddress}`];
    if (options.txHash) bukti.push(`Transaksi: ${options.txHash}`);
    const teksBukti = bukti.join('     ');
    hal.tulis(teksBukti, 20, 201, { size: hal.pas(teksBukti, 257, 8, 6, 'biasa'), warna: REDUP });

    if (cert.revoked) {
      const merah = '#c22525';
      pdf.setFillColor('#ffffff');
      pdf.setDrawColor(merah);
      pdf.setLineWidth(0.8);
      const w = hal.lebar('DICABUT', 20, 'tebal') + 14;
      pdf.rect(277 - w, 18, w, 14, 'FD');
      hal.tulis('DICABUT', 270, 27.5, { size: 20, gaya: 'tebal', warna: merah, align: 'right' });
    }

    onProgress?.('Menyimpan file...');
    if (options.returnBlob) return pdf.output('blob');
    pdf.save(`certificate-${sanitizeFileName(cert.certificateId)}.pdf`);
  } catch (e) {
    const message = e instanceof Error ? e.message : 'Unknown error';
    console.error('PDF generation failed:', message, e);
    throw new Error(`Gagal generate PDF: ${message}`);
  }
}
