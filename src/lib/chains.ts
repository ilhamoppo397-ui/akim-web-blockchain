// Saklar jaringan. Di .env:  PUBLIC_ACTIVE_CHAIN=80002  (kosong = Sepolia)
// Alamat kontrak bersifat publik, jadi aman ditulis di sini.
export const SEPOLIA = 11155111;

export interface ChainInfo {
  key: string;
  contractAddress: string; // Sepolia dibaca dari .env
  deployBlock: number;
  explorer: string;
  rpcUrls: string[];
}

export const CHAINS: Record<number, ChainInfo> = {
  [SEPOLIA]: {
    key: 'sepolia',
    contractAddress: '',
    deployBlock: 11728000,
    explorer: 'https://sepolia.etherscan.io',
    rpcUrls: ['https://ethereum-sepolia-rpc.publicnode.com', 'https://1rpc.io/sepolia'],
  },
  80002: {
    key: 'polygon-amoy',
    contractAddress: '0xf0BA95d638cfD7b0D64Ca01c1FB8773a531de0D1',
    deployBlock: 55098002,
    explorer: 'https://amoy.polygonscan.com',
    rpcUrls: ['https://polygon-amoy-bor-rpc.publicnode.com', 'https://polygon-amoy.drpc.org'],
  },
  137: {
    key: 'polygon',
    contractAddress: '', // isi setelah kontrak dipasang di Polygon
    deployBlock: 0,
    explorer: 'https://polygonscan.com',
    rpcUrls: ['https://polygon-bor-rpc.publicnode.com', 'https://polygon.drpc.org'],
  },
};

const wanted = Number(import.meta.env.PUBLIC_ACTIVE_CHAIN);

// Jaringan tanpa alamat kontrak diabaikan supaya aplikasi tidak rusak
export const ACTIVE_CHAIN_ID: number = CHAINS[wanted]?.contractAddress ? wanted : SEPOLIA;

/** Jaringan yang diperiksa saat verifikasi: yang aktif, lalu Sepolia (sertifikat lama) */
export const VERIFY_CHAIN_IDS: number[] = Array.from(new Set([ACTIVE_CHAIN_ID, SEPOLIA]));
