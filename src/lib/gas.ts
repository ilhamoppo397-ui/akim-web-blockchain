import { ethers } from 'ethers';

// Polygon (Amoy dan mainnet) menolak transaksi dengan tip di bawah 25 gwei.
const POLYGON_CHAINS = [80002, 137];
const MIN_TIP = ethers.parseUnits('30', 'gwei');

export async function gasOverrides(provider: ethers.BrowserProvider) {
  const chainId = Number((await provider.getNetwork()).chainId);
  if (!POLYGON_CHAINS.includes(chainId)) return {};

  // Tanya langsung ke MetaMask. getFeeData() ethers memanggil server luar di Polygon mainnet.
  const [block, suggested] = await Promise.all([
    provider.getBlock('latest'),
    provider.send('eth_maxPriorityFeePerGas', []).catch(() => 0),
  ]);
  const wanted = BigInt(suggested);
  const tip = wanted > MIN_TIP ? wanted : MIN_TIP;
  return {
    maxPriorityFeePerGas: tip,
    maxFeePerGas: (block?.baseFeePerGas ?? 0n) * 2n + tip,
  };
}
