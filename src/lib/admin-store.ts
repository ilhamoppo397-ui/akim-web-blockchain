// Data kecil panel admin yang disimpan di browser ini saja (localStorage).
export interface CertTemplate {
  id: string;
  name: string;
  certType: string;
  issuer: string;
}

const TEMPLATE_KEY = 'akim_templates';
const ISSUER_KEY = 'akim_default_issuer';

export function getDefaultIssuer(): string {
  try { return localStorage.getItem(ISSUER_KEY) || 'Akim'; } catch { return 'Akim'; }
}

export function setDefaultIssuer(value: string) {
  localStorage.setItem(ISSUER_KEY, value);
}

export function getTemplates(): CertTemplate[] {
  try {
    const list = JSON.parse(localStorage.getItem(TEMPLATE_KEY) || '[]');
    return Array.isArray(list) ? list.filter((t) => t && t.id && t.name) : [];
  } catch {
    return [];
  }
}

export function saveTemplates(list: CertTemplate[]) {
  localStorage.setItem(TEMPLATE_KEY, JSON.stringify(list));
}

export function newCertificateId(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.getRandomValues(new Uint8Array(6));
  const random = Array.from(bytes, (b) => chars[b % chars.length]).join('');
  return `CERT-${new Date().getFullYear()}-${random}`;
}

export function escapeHtml(value: string): string {
  return String(value).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}
