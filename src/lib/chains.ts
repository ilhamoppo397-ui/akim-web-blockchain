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
    contractAddress: '0x685D825FEe8448b8506CaF9d5Ec20Ad97739c0A1', // versi 2 (penerbitan massal)
    deployBlock: 55157447,
    explorer: 'https://amoy.polygonscan.com',
    rpcUrls: ['https://polygon-amoy-bor-rpc.publicnode.com', 'https://polygon-amoy.drpc.org'],
  },
  137: {
    key: 'polygon',
    contractAddress: '0x328c04ccF7E8ceb14EfEc32ADD1F35C122aDA110', // versi 3 (penerbitan massal + pindah pemilik)
    deployBlock: 98876635,
    explorer: 'https://polygonscan.com',
    rpcUrls: ['https://polygon-bor-rpc.publicnode.com', 'https://polygon.drpc.org'],
  },
};

const wanted = Number(import.meta.env.PUBLIC_ACTIVE_CHAIN);

// Jaringan tanpa alamat kontrak diabaikan supaya aplikasi tidak rusak
export const ACTIVE_CHAIN_ID: number = CHAINS[wanted]?.contractAddress ? wanted : SEPOLIA;

/** Jaringan yang diperiksa saat verifikasi: yang aktif, lalu Sepolia (sertifikat lama) */
export const VERIFY_CHAIN_IDS: number[] = Array.from(new Set([ACTIVE_CHAIN_ID, SEPOLIA]));
