# Veiled DEX

## Overview
Veiled DEX is a confidential swap demo built on the Zama FHEVM. It enables users to swap wrapped USDT (wUSDT) and wrapped Zama (wZama) at a fixed rate of `1 wZama = 10 wUSDT` while keeping balances encrypted end-to-end. The project includes on-chain contracts, deployment/task tooling, and a React-based frontend that can display encrypted balances and reveal real balances only on user action.

## What this project does
- Provides two wrapped tokens (`WrapUSDT`, `WrapZama`) compatible with confidential balances.
- Implements a swap contract (`VeiledSwap`) that performs encrypted swaps in both directions at a fixed exchange rate.
- Exposes tasks to swap and decrypt balances for local testing and operational checks.
- Ships a frontend to show encrypted balances by default, then decrypt on demand.

## Problems this solves
- **Confidential asset exposure**: Standard DEX UIs and contracts expose balances and swap amounts. This project demonstrates encrypted balance tracking and swapping.
- **Predictable pricing for demos**: A fixed 1:10 rate removes price volatility and makes the demo deterministic for testing and onboarding.
- **End-to-end encrypted UX**: Users can verify that values stay encrypted until they explicitly decrypt them in the UI.

## Key advantages
- **Confidential by design**: The swap flow uses encrypted values; balances remain private by default.
- **Simple deterministic pricing**: Fixed-rate swapping enables reproducible testing.
- **Clear separation of concerns**: Tokens, swap logic, tasks, and frontend are split into distinct modules.
- **Operationally friendly**: Tasks automate balance checks and swaps without manual console work.
- **Minimal front-end dependencies**: The UI avoids heavy styling frameworks and uses direct wallet and chain access.

## Technology stack
- **Smart contracts**: Hardhat, Zama FHEVM
- **Contracts language**: Solidity
- **Frontend**: React + Vite
- **Wallet and chain access**: RainbowKit + viem
- **Contract reads**: viem
- **Contract writes**: ethers
- **Package manager**: npm

## Repository layout
- `contracts/`: Solidity contracts
- `deploy/`: deployment scripts (local + Sepolia)
- `tasks/`: Hardhat tasks (swap, decrypt balances, address display)
- `test/`: contract tests
- `deployments/`: deployment artifacts and ABIs
- `home/`: React frontend
- `docs/`: Zama references for contracts and frontend relayer

## Smart contracts
### WrapUSDT / WrapZama
- Confidential ERC7984-compatible tokens.
- 6 decimals for practical demo-level amounts.
- Public mint helper for faucet-style funding.

### VeiledSwap
- Swaps wUSDT <-> wZama at a fixed 1:10 ratio.
- Accepts and outputs encrypted amounts.
- Emits `SwapExecuted` with encrypted values.
- Maintains the invariant that balances stay encrypted.

## Frontend behavior
- Shows encrypted balances by default.
- Offers a user-triggered decrypt action to reveal actual balances.
- Reads contract state via viem and writes transactions via ethers.
- Uses locally stored contract addresses and ABIs (no frontend env vars).
- Avoids localhost-only networks and does not store data in localStorage.

## Deployment and configuration
- Contract deployment supports local node and Sepolia.
- Sepolia deployments require `INFURA_API_KEY` and `PRIVATE_KEY` in `.env`.
- A single private key is required; mnemonics are not used.
- Contract ABIs are generated into `deployments/sepolia` and copied to the frontend.
- After deploying to Sepolia, update the frontend config with the new addresses.

## Typical workflow
1. Install dependencies: `npm install`
2. Run tests: `npm test`
3. Deploy to a local node if needed: `npx hardhat deploy --network hardhat`
4. Deploy to Sepolia: `npx hardhat deploy --network sepolia`
5. Update frontend contract addresses using the Sepolia deployment output.
6. Run the frontend: `cd home && npm install && npm run dev`

## Testing
- Contract tests live in `test/`.
- Hardhat tasks can simulate swaps and decrypt balances for verification.

## Security and privacy notes
- The project is a demo and does not include price discovery or liquidity market making.
- The swap rate is fixed and not intended for production price discovery.
- Encrypted values are preserved across swaps to demonstrate confidentiality.

## Future roadmap
- Add more fixed-rate pairs to expand demo coverage.
- Add liquidity accounting and on-chain audit helpers for admins.
- Improve UX around decrypt actions and error recovery.
- Expand tests for edge cases and encrypted arithmetic.
- Add production-grade deployment and monitoring playbooks.

## License
See `LICENSE`.
