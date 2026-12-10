// src/pages/api/certificates.ts
import type { APIRoute } from 'astro';
import { getChainConfig } from '../../lib/chain-config';

// topic0 dari event CertificateIssued(string,string,string,uint256)
const CERTIFICATE_ISSUED_TOPIC0 =
  '0x96271eaf370790942baffd60b2c0f9dcadd6d8141dbca33de0c8fb12f0efd484';

// topic0 dari event CertificateRevoked(string,uint256)
const CERTIFICATE_REVOKED_TOPIC0 =
  '0x57bf3aad622f3cf905e8c86d1e40e1de99f3ea3a1c14decf97a8671c24fbe557';

interface ExplorerLog {
  address: string;
  topics: string[];
  data: string;
  blockNumber: string;
  timeStamp: string;
  transactionHash: string;
  logIndex: string;
}

interface ExplorerResponse {
  status: string;
  message: string;
  result: ExplorerLog[] | string;
}

interface NormalizedLog {
  blockNumber: number;
  timeStamp: number;
  txHash: string;
  logIndex: number;
  topics: string[];
  data: string;
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

async function fetchLogs(
  cfg: ReturnType<typeof getChainConfig>,
  topic0: string,
  label: string
): Promise<{ logs: NormalizedLog[]; error?: string }> {
  const pageSize = 1000;
  const all: NormalizedLog[] = [];
  let page = 1;

  while (page <= 10) {
    const params = new URLSearchParams({
      module: 'logs',
      action: 'getLogs',
      chainid: String(cfg.chainId),
      address: cfg.contractAddress,
      topic0,
      fromBlock: String(cfg.deployBlock),
      toBlock: 'latest',
      page: String(page),
      offset: String(pageSize),
      apikey: cfg.explorerApiKey,
    });

    let res: Response;
    try {
      res = await fetch(`${cfg.explorerApiUrl}?${params.toString()}`);
    } catch (e: any) {
      return { logs: all, error: `${label} request failed: ${e.message}` };
    }

    if (!res.ok) {
      return { logs: all, error: `${label} HTTP ${res.status}` };
    }

    let body: ExplorerResponse;
    try {
      body = (await res.json()) as ExplorerResponse;
    } catch {
      return { logs: all, error: `${label} returned non-JSON` };
    }

    if (body.status !== '1' || !Array.isArray(body.result)) {
      // Etherscan V2 mengembalikan status "0" + "No records found" bila kosong.
      // Pesannya bisa ada di "message" (result berupa array kosong) atau di "result".
      if (/no records/i.test(`${body.message} ${body.result}`)) {
        break;
      }
      return {
        logs: all,
        error: `${label} error: ${body.message} ${
          typeof body.result === 'string' ? body.result : ''
        }`,
      };
    }

    for (const l of body.result) {
      all.push({
        blockNumber: Number(l.blockNumber),
        timeStamp: Number(l.timeStamp),
        txHash: l.transactionHash,
        logIndex: Number(l.logIndex),
        topics: l.topics,
        data: l.data,
      });
    }

    if (body.result.length < pageSize) break;
    page += 1;
  }

  all.sort((a, b) => {
    const bn = a.blockNumber - b.blockNumber;
    if (bn !== 0) return bn;
    return a.logIndex - b.logIndex;
  });

  return { logs: all };
}

export const GET: APIRoute = async () => {
  let cfg;
  try {
    cfg = getChainConfig();
  } catch (e: any) {
    return json({ ok: false, error: e.message }, 500);
  }

  if (cfg.explorerApiUrl.includes('api-sepolia.etherscan.io')) {
    return json(
      {
        ok: false,
        error:
          'EXPLORER_API_URL masih memakai endpoint V1 yang deprecated. ' +
          'Ganti ke https://api.etherscan.io/v2/api di .env, lalu restart npm run dev.',
      },
      500
    );
  }

  const issuedRes = await fetchLogs(cfg, CERTIFICATE_ISSUED_TOPIC0, 'issued');
  const revokedRes = await fetchLogs(cfg, CERTIFICATE_REVOKED_TOPIC0, 'revoked');

  // Kalau salah satu jalur gagal total (bukan "No records"), laporkan ke klien.
  // "No records" sudah dianggap sukses dengan array kosong.
  if (issuedRes.error && issuedRes.logs.length === 0) {
    return json({ ok: false, error: issuedRes.error }, 502);
  }
  if (revokedRes.error && revokedRes.logs.length === 0) {
    return json({ ok: false, error: revokedRes.error }, 502);
  }

  const issued = issuedRes.logs;
  const revoked = revokedRes.logs;

  // Timestamp terbaru dari kedua event, untuk kartu "Last Event".
  let lastTs = 0;
  for (const l of issued) if (l.timeStamp > lastTs) lastTs = l.timeStamp;
  for (const l of revoked) if (l.timeStamp > lastTs) lastTs = l.timeStamp;

  return json({
    ok: true,
    chain: { name: cfg.name, chainId: cfg.chainId },
    issuedCount: issued.length,
    revokedCount: revoked.length,
    validCount: Math.max(0, issued.length - revoked.length),
    lastEventTs: lastTs,
    issued,
    revoked,
  });
};
