import { ACTIVE_NETWORK } from './networks';
import { ethers } from 'ethers';
import { gasOverrides } from './gas';
import { CERTIFICATE_ABI, BLOCKCHAIN_CONFIG } from './blockchain';

// ============================================
// TYPES
// ============================================

export interface WalletInfo {
  address: string;
  chainId: number;
  isOwner: boolean;
}

export interface IssueResult {
  success: boolean;
  txHash?: string;
  blockNumber?: number;
  certificateId?: string;
  error?: string;
}

// ============================================
// CHECK METAMASK
// ============================================

export function hasMetaMask(): boolean {
  return typeof window !== 'undefined' && !!(window as any).ethereum;
}

// ============================================
// CONNECT METAMASK
// ============================================

export async function connectMetaMask(): Promise<WalletInfo> {
  if (!hasMetaMask()) {
    throw new Error('MetaMask is not installed. Please install MetaMask to continue.');
  }

  const ethereum = (window as any).ethereum;

  try {
    const accounts = await ethereum.request({
      method: 'eth_requestAccounts',
    });

    if (!accounts || accounts.length === 0) {
      throw new Error('No wallet connected.');
    }

    const address = accounts[0];
    const chainIdHex = await ethereum.request({ method: 'eth_chainId' });
    const chainId = parseInt(chainIdHex, 16);

    // Check network
    if (chainId !== BLOCKCHAIN_CONFIG.chainId) {
      throw new Error(
        `Wrong network. Please switch MetaMask to ${ACTIVE_NETWORK.label}.`
      );
    }

    // Check if owner
    const isOwner = await checkIfOwner(address);

    return {
      address,
      chainId,
      isOwner,
    };
  } catch (err: any) {
    if (err.code === 4001) {
      throw new Error('Connection rejected in MetaMask.');
    }
    throw new Error(err.message || 'Failed to connect MetaMask.');
  }
}

// ============================================
// CHECK IF OWNER
// ============================================

export async function checkIfOwner(address: string): Promise<boolean> {
  try {
    // Utamakan MetaMask; RPC publik hanya cadangan
    const provider = hasMetaMask()
      ? new ethers.BrowserProvider((window as any).ethereum)
      : new ethers.JsonRpcProvider(BLOCKCHAIN_CONFIG.rpcUrl);
    const contract = new ethers.Contract(
      BLOCKCHAIN_CONFIG.contractAddress,
      CERTIFICATE_ABI,
      provider
    );
    const owner = await contract.getOwner();
    return owner.toLowerCase() === address.toLowerCase();
  } catch {
    return false;
  }
}

// ============================================
// ISSUE CERTIFICATE (via MetaMask)
// ============================================

export async function issueCertificate(
  certificateId: string,
  recipientName: string,
  certificateType: string,
  issuer: string
): Promise<IssueResult> {
  if (!hasMetaMask()) {
    return {
      success: false,
      error: 'MetaMask is not installed.',
    };
  }

  const ethereum = (window as any).ethereum;

  try {
    // 1. Get signer (via MetaMask — bukan private key)
    const provider = new ethers.BrowserProvider(ethereum);
    const signer = await provider.getSigner();

    // 2. Verify network
    const network = await provider.getNetwork();
    if (Number(network.chainId) !== BLOCKCHAIN_CONFIG.chainId) {
      return {
        success: false,
        error: `Wrong network. Please switch to ${ACTIVE_NETWORK.label} in MetaMask.`,
      };
    }

    // 3. Verify owner
    const signerAddress = await signer.getAddress();
    const isOwner = await checkIfOwner(signerAddress);
    if (!isOwner) {
      return {
        success: false,
        error: 'Your wallet is not authorized. Only the contract owner can issue certificates.',
      };
    }

    // 4. Prepare contract
    const contract = new ethers.Contract(
      BLOCKCHAIN_CONFIG.contractAddress,
      CERTIFICATE_ABI,
      signer
    );

    // 5. Generate certificate hash
    const certHash = ethers.keccak256(
      ethers.toUtf8Bytes(`${certificateId}-${recipientName}-${certificateType}`)
    );

    // 6. Send transaction
    const tx = await contract.issueCertificate(
      certificateId,
      recipientName,
      certificateType,
      issuer,
      certHash,
      await gasOverrides(provider)
    );

    // 7. Wait for confirmation
    const receipt = await tx.wait();

    return {
      success: true,
      txHash: receipt.hash,
      blockNumber: receipt.blockNumber,
      certificateId,
    };
  } catch (err: any) {
    if (err.code === 4001) {
      return {
        success: false,
        error: 'Transaction rejected in MetaMask.',
      };
    }
    if (err.code === 'INSUFFICIENT_FUNDS') {
      return {
        success: false,
        error: `Insufficient ${ACTIVE_NETWORK.currency} for gas on ${ACTIVE_NETWORK.label}.`,
      };
    }
    if (err.message?.includes('Certificate already exists')) {
      return {
        success: false,
        error: `Certificate ID "${certificateId}" already exists on the blockchain.`,
      };
    }
    return {
      success: false,
      error: err.message || 'Transaction failed. Please try again.',
    };
  }
}

// ============================================
// PENERBITAN MASSAL (kontrak versi 2)
// ============================================

const BATCH_SIZE = 25; // per transaksi; aman di bawah batas kontrak (50)

/** Berapa sertifikat per transaksi. 1 berarti kontrak lama (satu per satu). */
export async function getBatchSize(): Promise<number> {
  try {
    const provider = new ethers.BrowserProvider((window as any).ethereum);
    if (Number((await provider.getNetwork()).chainId) !== BLOCKCHAIN_CONFIG.chainId) return 1;
    const contract = new ethers.Contract(BLOCKCHAIN_CONFIG.contractAddress, CERTIFICATE_ABI, provider);
    return Math.min(BATCH_SIZE, Number(await contract.BATCH_LIMIT()));
  } catch {
    return 1;
  }
}

export async function issueBatch(
  items: { id: string; name: string; type: string; issuer: string }[]
): Promise<IssueResult> {
  try {
    const provider = new ethers.BrowserProvider((window as any).ethereum);
    const signer = await provider.getSigner();

    if (Number((await provider.getNetwork()).chainId) !== BLOCKCHAIN_CONFIG.chainId) {
      return { success: false, error: `Wrong network. Please switch to ${ACTIVE_NETWORK.label} in MetaMask.` };
    }
    if (!(await checkIfOwner(await signer.getAddress()))) {
      return { success: false, error: 'Your wallet is not authorized. Only the contract owner can issue certificates.' };
    }

    const contract = new ethers.Contract(BLOCKCHAIN_CONFIG.contractAddress, CERTIFICATE_ABI, signer);
    const tx = await contract.issueBatch(
      items.map((i) => ({
        certificateId: i.id,
        recipientName: i.name,
        certificateType: i.type,
        issuer: i.issuer,
        certificateHash: ethers.keccak256(ethers.toUtf8Bytes(`${i.id}-${i.name}-${i.type}`)),
      })),
      await gasOverrides(provider)
    );
    const receipt = await tx.wait();
    return { success: true, txHash: receipt.hash, blockNumber: receipt.blockNumber };
  } catch (err: any) {
    if (err.code === 4001 || err.code === 'ACTION_REJECTED') {
      return { success: false, error: 'Transaction rejected in MetaMask.' };
    }
    if (err.code === 'INSUFFICIENT_FUNDS') {
      return { success: false, error: `Insufficient ${ACTIVE_NETWORK.currency} for gas on ${ACTIVE_NETWORK.label}.` };
    }
    return { success: false, error: err.message || 'Transaction failed. Please try again.' };
  }
}
