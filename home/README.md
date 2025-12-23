# Veiled DEX Frontend

React + Vite dashboard for the wUSDT / wZama confidential swap. Reads balances with `viem`, writes with `ethers`, and handles user decryption through the Zama relayer SDK.

## Setup
1. `npm install`
2. Ensure `home/src/config/contracts.ts` has the live Sepolia addresses (ABIs are prefilled from `deployments/sepolia`).

## Run
- Dev server: `npm run dev`
- Build: `npm run build`

## Features
- Display encrypted balances for wUSDT and wZama with on-demand decryption through the relayer.
- Set ERC7984 operator approvals for the swap contract.
- Fixed-rate swaps (1 wZama = 10 wUSDT) in both directions using encrypted inputs.
- Demo faucet buttons to mint encrypted tokens for the connected wallet.
