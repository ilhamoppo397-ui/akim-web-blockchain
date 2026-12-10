// Daftar jaringan. Semua tulisan jaringan di panel admin mengikuti ACTIVE_NETWORK.
import { BLOCKCHAIN_CONFIG } from './blockchain';

export interface Network {
  chainId: number;
  name: string;
  label: string;
  currency: string;
  rpcUrl: string;
  explorer: string;
  testnet: boolean;
  note: string;
}

export const NETWORKS: Network[] = [
  { chainId: 11155111, name: 'Sepolia', label: 'Sepolia Testnet', currency: 'ETH', rpcUrl: 'https://ethereum-sepolia-rpc.publicnode.com', explorer: 'https://sepolia.etherscan.io', testnet: true, note: 'Jaringan uji Ethereum. Gratis, bukan untuk pelanggan.' },
  { chainId: 80002, name: 'Polygon Amoy', label: 'Polygon Amoy Testnet', currency: 'POL', rpcUrl: 'https://polygon-amoy-bor-rpc.publicnode.com', explorer: 'https://amoy.polygonscan.com', testnet: true, note: 'Jaringan uji Polygon. Latihan sebelum pindah.' },
  { chainId: 137, name: 'Polygon', label: 'Polygon Mainnet', currency: 'POL', rpcUrl: 'https://polygon-bor-rpc.publicnode.com', explorer: 'https://polygonscan.com', testnet: false, note: 'Jaringan utama untuk pelanggan. Biaya gas dibayar dengan POL.' },
];

/** Jaringan yang sedang dipakai aplikasi, mengikuti BLOCKCHAIN_CONFIG.chainId */
export const ACTIVE_NETWORK: Network =
  NETWORKS.find((n) => n.chainId === BLOCKCHAIN_CONFIG.chainId) || NETWORKS[0];

const KEY = 'akim_contracts';

export function getSavedContracts(): Record<number, string> {
  try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch { return {}; }
}

export function saveContract(chainId: number, address: string) {
  localStorage.setItem(KEY, JSON.stringify({ ...getSavedContracts(), [chainId]: address }));
}

export async function switchWalletNetwork(net: Network) {
  const ethereum = (window as any).ethereum;
  if (!ethereum) throw new Error('MetaMask tidak ditemukan.');
  const chainId = '0x' + net.chainId.toString(16);
  try {
    await ethereum.request({ method: 'wallet_switchEthereumChain', params: [{ chainId }] });
  } catch (err: any) {
    if (err?.code !== 4902) throw err; // 4902: jaringan belum ada di MetaMask
    await ethereum.request({
      method: 'wallet_addEthereumChain',
      params: [{
        chainId,
        chainName: net.label,
        nativeCurrency: { name: net.currency, symbol: net.currency, decimals: 18 },
        rpcUrls: [net.rpcUrl],
        blockExplorerUrls: [net.explorer],
      }],
    });
  }
}
