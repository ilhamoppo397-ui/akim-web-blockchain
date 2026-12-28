// src/pages/api/verify.ts
import type { APIRoute } from 'astro';
import { getChainConfig } from '../../lib/chain-config';
import { CERTIFICATE_ABI } from '../../lib/blockchain';
import { ethers } from 'ethers';
import { VERIFY_CHAIN_IDS } from '../../lib/chains';

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

async function lookup(certId: string, chainId: number): Promise<Response> {
  let cfg;
  try {
    cfg = getChainConfig(chainId);
  } catch (e: any) {
    return json({ ok: false, error: e.message }, 500);
  }

  const iface = new ethers.Interface(CERTIFICATE_ABI);

  const params = new URLSearchParams({
    module: 'proxy',
    action: 'eth_call',
    chainid: String(cfg.chainId),
    to: cfg.contractAddress,
    data: iface.encodeFunctionData('verifyCertificate', [certId]),
    tag: 'latest',
    apikey: cfg.explorerApiKey,
  });

  let res: Response;
  try {
    res = await fetch(`${cfg.explorerApiUrl}?${params.toString()}`);
  } catch (e: any) {
    return json({ ok: false, error: `Etherscan request failed: ${e.message}` }, 502);
  }

  if (!res.ok) {
    return json({ ok: false, error: `Etherscan HTTP ${res.status}` }, 502);
  }

  let body: any;
  try {
    body = await res.json();
  } catch {
    return json({ ok: false, error: 'Etherscan returned non-JSON' }, 502);
  }

  // Kontrak menolak (revert) = sertifikat tidak ada
  if (/revert/i.test(body.error?.message || '')) {
    return json({ ok: false, error: 'Certificate not found' }, 404);
  }

  // Jawaban "proxy" berformat JSON-RPC: { jsonrpc, id, result } tanpa field "status".
  // Kalau gagal (API key, rate limit, dll.), result bukan data hex.
  if (body.error || typeof body.result !== 'string' || !body.result.startsWith('0x')) {
    const reason = body.error?.message || body.result || body.message || 'unknown';
    return json({ ok: false, error: `Etherscan error: ${reason}` }, 502);
  }

  // Decode hasil eth_call
  let parsed;
  try {
    const decoded = iface.decodeFunctionResult('verifyCertificate', body.result);
    // Mendukung ABI yang mengembalikan satu struct maupun beberapa nilai terpisah
    const cert: any = decoded.length === 1 ? decoded[0] : decoded;

    parsed = {
      certificateId: cert.certificateId,
      recipientName: cert.recipientName,
      certificateType: cert.certificateType,
      issuer: cert.issuer,
      issuedAt: Number(cert.issuedAt),
      certificateHash: cert.certificateHash,
      revoked: cert.revoked,
      exists: cert.exists,
    };
  } catch (e: any) {
    return json({ ok: false, error: `Decode failed: ${e.message}` }, 500);
  }

  if (!parsed.exists) {
    return json({ ok: false, error: 'Certificate not found' }, 404);
  }

  return json({ ok: true, cert: parsed, chainId });
}

export const GET: APIRoute = async ({ url }) => {
  const certId = url.searchParams.get('id');
  if (!certId) {
    return json({ ok: false, error: 'Missing id parameter' }, 400);
  }
  // Tolak isian aneh sebelum memakai kuota API Etherscan
  if (certId.length > 64 || !/^[\w-]+$/.test(certId)) {
    return json({ ok: false, error: 'Certificate not found' }, 404);
  }

  // Cari di jaringan aktif dulu, lalu Sepolia untuk sertifikat lama
  let response = json({ ok: false, error: 'Certificate not found' }, 404);
  for (const chainId of VERIFY_CHAIN_IDS) {
    response = await lookup(certId, chainId);
    // Hanya "tidak ditemukan" yang lanjut ke jaringan berikutnya
    if (response.status !== 404) break;
  }
  return response;
};
