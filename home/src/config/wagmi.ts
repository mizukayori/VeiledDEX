import { getDefaultConfig } from '@rainbow-me/rainbowkit';
import { sepolia } from 'wagmi/chains';

export const config = getDefaultConfig({
  appName: 'Veiled DEX',
  projectId: '913f0ef763f7d4f14ed59cd1870e7d21',
  chains: [sepolia],
  ssr: false,
});
