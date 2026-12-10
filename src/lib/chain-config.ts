// src/lib/chain-config.ts
// Konfigurasi per-jaringan. Nilai aktual dibaca dari .env, bukan hardcode.
// Untuk pindah jaringan: ubah .env, bukan file ini.

import { ACTIVE_CHAIN_ID, CHAINS, SEPOLIA } from './chains';

export interface ChainConfig {
  name: string;
  chainId: number;
  explorerApiUrl: string;
  explorerAddressUrl: string;
  contractAddress: string;
  explorerApiKey: string;
  deployBlock: number;
}

function required(name: string): string {
  const v = import.meta.env[name];
  if (!v || typeof v !== 'string' || v.length === 0) {
    throw new Error(`[chain-config] Environment variable ${name} is not set`);
  }
  return v;
}

function optionalNumber(name: string, fallback: number): number {
  const v = import.meta.env[name];
  if (!v) return fallback;
  const n = Number(v);
  if (!Number.isFinite(n)) {
    throw new Error(`[chain-config] Environment variable ${name} is not a valid number: ${v}`);
  }
  return n;
}

export function getChainConfig(chainId: number = ACTIVE_CHAIN_ID): ChainConfig {
  if (chainId !== SEPOLIA) {
    const chain = CHAINS[chainId];
    if (!chain?.contractAddress) {
      throw new Error(`[chain-config] Kontrak belum dipasang di chain ${chainId}`);
    }
    return {
      name: chain.key,
      chainId,
      explorerApiUrl: required('EXPLORER_API_URL'),
      explorerAddressUrl: `${chain.explorer}/address/`,
      contractAddress: chain.contractAddress,
      explorerApiKey: required('EXPLORER_API_KEY'),
      deployBlock: chain.deployBlock,
    };
  }

  return {
    name: import.meta.env.CHAIN_NAME ?? 'sepolia',
    chainId: optionalNumber('CHAIN_ID', 11155111),
    explorerApiUrl: required('EXPLORER_API_URL'),
    explorerAddressUrl: required('EXPLORER_ADDRESS_URL'),
    contractAddress: required('CONTRACT_ADDRESS'),
    explorerApiKey: required('EXPLORER_API_KEY'),
    deployBlock: optionalNumber('DEPLOY_BLOCK', 11728534),
  };
}
