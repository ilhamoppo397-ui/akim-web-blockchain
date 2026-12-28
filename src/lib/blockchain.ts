import { ethers } from 'ethers';
import { getChainConfig } from './chain-config';
import { ACTIVE_CHAIN_ID, CHAINS, SEPOLIA, VERIFY_CHAIN_IDS } from './chains';

// ============================================
// ABI — DigitalCertificate Contract
// ============================================

export const CERTIFICATE_ABI = [
  {
    inputs: [],
    stateMutability: 'nonpayable',
    type: 'constructor',
  },
  {
    anonymous: false,
    inputs: [
      { indexed: true, internalType: 'string', name: 'certificateId', type: 'string' },
      { indexed: false, internalType: 'string', name: 'recipientName', type: 'string' },
      { indexed: false, internalType: 'string', name: 'certificateType', type: 'string' },
      { indexed: false, internalType: 'uint256', name: 'issuedAt', type: 'uint256' },
    ],
    name: 'CertificateIssued',
    type: 'event',
  },
  {
    anonymous: false,
    inputs: [
      { indexed: true, internalType: 'string', name: 'certificateId', type: 'string' },
      { indexed: false, internalType: 'uint256', name: 'revokedAt', type: 'uint256' },
    ],
    name: 'CertificateRevoked',
    type: 'event',
  },
  {
    inputs: [],
    name: 'getOwner',
    outputs: [{ internalType: 'address', name: '', type: 'address' }],
    stateMutability: 'view',
    type: 'function',
  },
  {
    inputs: [
      { internalType: 'string', name: '_certificateId', type: 'string' },
      { internalType: 'string', name: '_recipientName', type: 'string' },
      { internalType: 'string', name: '_certificateType', type: 'string' },
      { internalType: 'string', name: '_issuer', type: 'string' },
      { internalType: 'bytes32', name: '_certificateHash', type: 'bytes32' },
    ],
    name: 'issueCertificate',
    outputs: [],
    stateMutability: 'nonpayable',
    type: 'function',
  },
  // Kontrak versi 2: penerbitan massal
  {
    inputs: [],
    name: 'BATCH_LIMIT',
    outputs: [{ internalType: 'uint256', name: '', type: 'uint256' }],
    stateMutability: 'view',
    type: 'function',
  },
  {
    inputs: [
      {
        components: [
          { internalType: 'string', name: 'certificateId', type: 'string' },
          { internalType: 'string', name: 'recipientName', type: 'string' },
          { internalType: 'string', name: 'certificateType', type: 'string' },
          { internalType: 'string', name: 'issuer', type: 'string' },
          { internalType: 'bytes32', name: 'certificateHash', type: 'bytes32' },
        ],
        internalType: 'struct DigitalCertificate.Input[]',
        name: '_items',
        type: 'tuple[]',
      },
    ],
    name: 'issueBatch',
    outputs: [],
    stateMutability: 'nonpayable',
    type: 'function',
  },
  {
    inputs: [],
    name: 'owner',
    outputs: [{ internalType: 'address', name: '', type: 'address' }],
    stateMutability: 'view',
    type: 'function',
  },
  {
    inputs: [{ internalType: 'string', name: '_certificateId', type: 'string' }],
    name: 'revokeCertificate',
    outputs: [],
    stateMutability: 'nonpayable',
    type: 'function',
  },
  {
    inputs: [{ internalType: 'string', name: '_certificateId', type: 'string' }],
    name: 'verifyCertificate',
    outputs: [
      {
        components: [
          { internalType: 'string', name: 'certificateId', type: 'string' },
          { internalType: 'string', name: 'recipientName', type: 'string' },
          { internalType: 'string', name: 'certificateType', type: 'string' },
          { internalType: 'string', name: 'issuer', type: 'string' },
          { internalType: 'uint256', name: 'issuedAt', type: 'uint256' },
          { internalType: 'bytes32', name: 'certificateHash', type: 'bytes32' },
          { internalType: 'bool', name: 'revoked', type: 'bool' },
          { internalType: 'bool', name: 'exists', type: 'bool' },
        ],
        internalType: 'struct DigitalCertificate.Cert',
        name: '',
        type: 'tuple',
      },
    ],
    stateMutability: 'view',
    type: 'function',
  },
] as const;

// ============================================
// CONFIG — Diambil dari chain-config.ts (.env) & fallback
// ============================================

let config;
try {
  config = getChainConfig(11155111);
} catch (e) {
  // Fallback jika .env belum diset sepenuhnya, supaya aplikasi tidak crash total
  config = {
    name: import.meta.env.PUBLIC_BLOCKCHAIN_NETWORK || 'hardhat-local',
    chainId: Number(import.meta.env.PUBLIC_CHAIN_ID || 31337),
    contractAddress:
      import.meta.env.PUBLIC_CERTIFICATE_CONTRACT_ADDRESS ||
      '0x5FbDB2315678afecb367f032d93F642f64180aa3',
    deployBlock: Number(import.meta.env.PUBLIC_CERTIFICATE_DEPLOYMENT_BLOCK || 0),
    explorerApiUrl: '',
    explorerAddressUrl: '',
    explorerApiKey: ''
  } as any;
}

// Jaringan aktif diatur di chains.ts (PUBLIC_ACTIVE_CHAIN). RPC lokal diabaikan.
const envRpcUrl = import.meta.env.PUBLIC_RPC_URL;

export function configFor(chainId: number) {
  if (chainId !== SEPOLIA && CHAINS[chainId]) {
    const chain = CHAINS[chainId];
    return {
      rpcUrl: chain.rpcUrls[0],
      contractAddress: chain.contractAddress,
      network: chain.key,
      chainId,
      deploymentBlock: chain.deployBlock,
      fallbackRpcUrls: chain.rpcUrls,
    };
  }
  return {
    rpcUrl:
      envRpcUrl && !/127\.0\.0\.1|localhost/.test(envRpcUrl)
        ? envRpcUrl
        : CHAINS[SEPOLIA].rpcUrls[0],
    contractAddress:
      import.meta.env.PUBLIC_CERTIFICATE_CONTRACT_ADDRESS || config.contractAddress,
    network: 'sepolia',
    chainId: SEPOLIA,
    deploymentBlock:
      Number(import.meta.env.PUBLIC_CERTIFICATE_DEPLOYMENT_BLOCK || config.deployBlock) ||
      CHAINS[SEPOLIA].deployBlock,
    // RPC tambahan untuk fallback saat query event (karena publicnode sering pruned)
    fallbackRpcUrls: CHAINS[SEPOLIA].rpcUrls,
  };
}

export const BLOCKCHAIN_CONFIG = configFor(ACTIVE_CHAIN_ID);

// ============================================
// TYPES
// ============================================

export interface CertificateData {
  certificateId: string;
  recipientName: string;
  certificateType: string;
  issuer: string;
  issuedAt: number;
  certificateHash: string;
  revoked: boolean;
  exists: boolean;
}

export interface VerifyResult {
  success: boolean;
  data?: CertificateData;
  error?: string;
  chainId?: number;
}

export interface BlockchainStatus {
  connected: boolean;
  network: string;
  rpcUrl: string;
  contractAddress: string;
  chainId: number;
  blockNumber?: number;
}

// ============================================
// PROVIDER — read-only dengan Timeout & Fallback
// ============================================

function createTimeoutProvider(url: string): ethers.JsonRpcProvider {
  // staticNetwork: true mencegah ethers melakukan _detectNetwork berulang yang menyebabkan loop
  return new ethers.JsonRpcProvider(url, undefined, { staticNetwork: true });
}

export function getProvider(): ethers.JsonRpcProvider {
  return createTimeoutProvider(BLOCKCHAIN_CONFIG.rpcUrl);
}

export function getContract(): ethers.Contract {
  const provider = getProvider();
  return new ethers.Contract(
    BLOCKCHAIN_CONFIG.contractAddress,
    CERTIFICATE_ABI,
    provider
  );
}

// ============================================
// VERIFY CERTIFICATE
// ============================================

export async function verifyCertificate(
  certificateId: string
): Promise<VerifyResult> {
  try {
    // Jaringan aktif dulu, lalu Sepolia untuk sertifikat lama
    for (const chainId of VERIFY_CHAIN_IDS) {
      const cfg = configFor(chainId);
      const contract = new ethers.Contract(
        cfg.contractAddress,
        CERTIFICATE_ABI,
        createTimeoutProvider(cfg.rpcUrl)
      );
      const result = await contract.verifyCertificate(certificateId);
      if (!result || !result.exists) continue;

      return {
        success: true,
        chainId,
        data: {
          certificateId: result.certificateId,
          recipientName: result.recipientName,
          certificateType: result.certificateType,
          issuer: result.issuer,
          issuedAt: Number(result.issuedAt),
          certificateHash: result.certificateHash,
          revoked: result.revoked,
          exists: result.exists,
        },
      };
    }

    return {
      success: false,
      error: 'Certificate tidak ditemukan di blockchain.',
    };
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Unknown error saat membaca blockchain.';
    return {
      success: false,
      error: `Gagal baca blockchain: ${message}`,
    };
  }
}

// ============================================
// GET CERTIFICATE TX HASH
// ============================================

const TX_CACHE_PREFIX = 'certificate_tx_';

export async function getCertificateTxHash(
  certificateId: string,
  chainId: number = ACTIVE_CHAIN_ID
): Promise<string | null> {
  if (!certificateId) return null;
  const cfg = configFor(chainId);
  const cacheKey = TX_CACHE_PREFIX + (chainId === SEPOLIA ? '' : chainId + '_') + certificateId;

  // Cek cache dulu (tapi cache bukan sumber kebenaran)
  try {
    const cached =
      typeof localStorage !== 'undefined'
        ? localStorage.getItem(cacheKey)
        : null;
    if (cached && cached.startsWith('0x')) {
      return cached;
    }
  } catch {
    // localStorage tidak tersedia — lanjut tanpa cache
  }

  const deploymentBlock = cfg.deploymentBlock || 0;
  const filterSignature = 'CertificateIssued';
  const contractAddress = cfg.contractAddress;

  // Fungsi internal untuk mencoba query pada satu RPC
  const tryQueryOnRpc = async (rpcUrl: string): Promise<string | null> => {
    const provider = createTimeoutProvider(rpcUrl);
    const contract = new ethers.Contract(contractAddress, CERTIFICATE_ABI, provider);
    const filter = contract.filters[filterSignature](certificateId);

    // Waktu terbit di kontrak sama dengan waktu blok transaksinya,
    // jadi bloknya cukup dicari dengan pencarian biner (tanpa memindai semua blok).
    const cert = await contract.verifyCertificate(certificateId);
    if (!cert.exists) return null;
    const issuedAt = Number(cert.issuedAt);

    let low = deploymentBlock;
    let high = await provider.getBlockNumber();
    while (low < high) {
      const middle = Math.floor((low + high) / 2);
      const block = await provider.getBlock(middle);
      if (!block) throw new Error(`Blok ${middle} tidak tersedia`);
      if (block.timestamp < issuedAt) low = middle + 1;
      else high = middle;
    }

    const events = await contract.queryFilter(filter, low, low);
    return events.length > 0 ? events[0].transactionHash : null;
  };

  // 1. Coba pakai RPC utama
  try {
    const res = await tryQueryOnRpc(cfg.rpcUrl);
    if (res) {
      try {
        if (typeof localStorage !== 'undefined') {
          localStorage.setItem(cacheKey, res);
        }
      } catch {}
      return res;
    }
  } catch (err) {
    console.warn(`Gagal di RPC utama (${cfg.rpcUrl}):`, err);
  }

  // 2. Coba RPC fallback (publicnode, 1rpc) jika RPC utama gagal atau pruned total
  for (const fallbackUrl of cfg.fallbackRpcUrls) {
    try {
      const res = await tryQueryOnRpc(fallbackUrl);
      if (res) {
        try {
          if (typeof localStorage !== 'undefined') {
            localStorage.setItem(cacheKey, res);
          }
        } catch {}
        return res;
      }
    } catch (err) {
      console.warn(`Gagal di RPC fallback (${fallbackUrl}):`, err);
    }
  }

  // Jika semua gagal
  console.warn('getCertificateTxHash gagal di semua RPC yang tersedia.');
  return null;
}

// ============================================
// BLOCKCHAIN STATUS
// ============================================

export async function getBlockchainStatus(): Promise<BlockchainStatus> {
  const base = {
    network: BLOCKCHAIN_CONFIG.network,
    rpcUrl: BLOCKCHAIN_CONFIG.rpcUrl,
    contractAddress: BLOCKCHAIN_CONFIG.contractAddress,
    chainId: BLOCKCHAIN_CONFIG.chainId,
  };

  try {
    const provider = getProvider();
    const blockNumber = await provider.getBlockNumber();
    return {
      ...base,
      connected: true,
      blockNumber,
    };
  } catch {
    return {
      ...base,
      connected: false,
    };
  }
}

// ============================================
// HELPERS
// ============================================

export function formatAddress(address: string): string {
  if (!address || address.length < 10) return address;
  return `${address.slice(0, 6)}...${address.slice(-4)}`;
}

export function formatHash(hash: string): string {
  if (!hash || hash.length < 10) return hash;
  return `${hash.slice(0, 10)}...${hash.slice(-8)}`;
}

export function formatDate(timestamp: number): string {
  return new Date(timestamp * 1000).toLocaleString('id-ID', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Jakarta', // supaya tanggal sama di perangkat mana pun
    timeZoneName: 'short',
  });
}