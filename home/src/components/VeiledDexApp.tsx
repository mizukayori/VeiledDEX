import { useMemo, useState } from 'react';
import { useAccount, useReadContract } from 'wagmi';
import { Contract, ZeroAddress, ZeroHash, formatUnits, parseUnits } from 'ethers';

import { useEthersSigner } from '../hooks/useEthersSigner';
import { useZamaInstance } from '../hooks/useZamaInstance';
import { CONTRACTS, DECIMALS, USDT_PER_ZAMA } from '../config/contracts';
import { Header } from './Header';
import '../styles/VeiledDex.css';

type SwapDirection = 'usdtToZama' | 'zamaToUsdt';
type TokenKey = 'wrapUsdt' | 'wrapZama';

const TOKEN_COPY: Record<TokenKey, { name: string; accent: string; description: string }> = {
  wrapUsdt: {
    name: 'Wrapped USDT',
    accent: '#5ad0ff',
    description: 'Encrypted stablecoin balance',
  },
  wrapZama: {
    name: 'Wrapped Zama',
    accent: '#e0ff6f',
    description: 'Encrypted Zama balance',
  },
};

function formatEncrypted(value?: string) {
  if (!value) return '–';
  if (value === ZeroHash) return '0x0';
  return `${value.slice(0, 10)}...${value.slice(-6)}`;
}

export function VeiledDexApp() {
  const { address, isConnected } = useAccount();
  const signer = useEthersSigner();
  const { instance, isLoading: isZamaLoading, error: zamaError } = useZamaInstance();
  const hasDeployedContracts =
    CONTRACTS.wrapUsdt.address !== ZeroAddress &&
    CONTRACTS.wrapZama.address !== ZeroAddress &&
    CONTRACTS.veiledSwap.address !== ZeroAddress;

  const [direction, setDirection] = useState<SwapDirection>('usdtToZama');
  const [amount, setAmount] = useState('');
  const [clearBalances, setClearBalances] = useState<Partial<Record<TokenKey, string>>>({});
  const [isDecrypting, setIsDecrypting] = useState<Partial<Record<TokenKey, boolean>>>({});
  const [isSwapping, setIsSwapping] = useState(false);
  const [isMinting, setIsMinting] = useState<Partial<Record<TokenKey, boolean>>>({});
  const [banner, setBanner] = useState('');
  const [error, setError] = useState('');

  const usdtBalance = useReadContract({
    address: CONTRACTS.wrapUsdt.address as `0x${string}`,
    abi: CONTRACTS.wrapUsdt.abi,
    functionName: 'confidentialBalanceOf',
    args: address ? [address] : undefined,
    query: { enabled: !!address && hasDeployedContracts },
  });

  const zamaBalance = useReadContract({
    address: CONTRACTS.wrapZama.address as `0x${string}`,
    abi: CONTRACTS.wrapZama.abi,
    functionName: 'confidentialBalanceOf',
    args: address ? [address] : undefined,
    query: { enabled: !!address && hasDeployedContracts },
  });

  const usdtOperator = useReadContract({
    address: CONTRACTS.wrapUsdt.address as `0x${string}`,
    abi: CONTRACTS.wrapUsdt.abi,
    functionName: 'isOperator',
    args: address ? [address, CONTRACTS.veiledSwap.address] : undefined,
    query: { enabled: !!address && hasDeployedContracts },
  });

  const zamaOperator = useReadContract({
    address: CONTRACTS.wrapZama.address as `0x${string}`,
    abi: CONTRACTS.wrapZama.abi,
    functionName: 'isOperator',
    args: address ? [address, CONTRACTS.veiledSwap.address] : undefined,
    query: { enabled: !!address && hasDeployedContracts },
  });

  const estimatedOutput = useMemo(() => {
    try {
      const parsed = parseUnits(amount || '0', DECIMALS);
      const scaled =
        direction === 'usdtToZama' ? parsed / BigInt(USDT_PER_ZAMA) : parsed * BigInt(USDT_PER_ZAMA);
      return formatUnits(scaled, DECIMALS);
    } catch {
      return '0';
    }
  }, [amount, direction]);

  const updateBanner = (message: string) => {
    setBanner(message);
    setError('');
  };

  const updateError = (message: string) => {
    setError(message);
    setBanner('');
  };

  const handleDecrypt = async (token: TokenKey) => {
    if (!address) {
      updateError('Connect your wallet to decrypt balances.');
      return;
    }
    if (!hasDeployedContracts) {
      updateError('Deploy contracts to Sepolia and update addresses before decrypting.');
      return;
    }
    if (!instance) {
      updateError('Encryption service is still initializing.');
      return;
    }
    if (!hasDeployedContracts) {
      updateError('Deploy contracts to Sepolia and update addresses before swapping.');
      return;
    }
    const signerInstance = await signer;
    if (!signerInstance) {
      updateError('Unable to load signer.');
      return;
    }

    const encryptedHandle =
      token === 'wrapUsdt' ? (usdtBalance.data as string | undefined) : (zamaBalance.data as string | undefined);
    if (!encryptedHandle || encryptedHandle === ZeroHash) {
      setClearBalances((prev) => ({ ...prev, [token]: '0' }));
      return;
    }

    try {
      setIsDecrypting((prev) => ({ ...prev, [token]: true }));
      const keypair = instance.generateKeypair();
      const startTime = Math.floor(Date.now() / 1000).toString();
      const durationDays = '10';
      const contractAddress = token === 'wrapUsdt' ? CONTRACTS.wrapUsdt.address : CONTRACTS.wrapZama.address;
      const contractList = [contractAddress];

      const eip712 = instance.createEIP712(keypair.publicKey, contractList, startTime, durationDays);
      const signature = await signerInstance.signTypedData(
        eip712.domain,
        { UserDecryptRequestVerification: eip712.types.UserDecryptRequestVerification },
        eip712.message
      );

      const result = await instance.userDecrypt(
        [{ handle: encryptedHandle, contractAddress }],
        keypair.privateKey,
        keypair.publicKey,
        signature.replace('0x', ''),
        contractList,
        address,
        startTime,
        durationDays
      );

      const decrypted = result[encryptedHandle] || '0';
      setClearBalances((prev) => ({ ...prev, [token]: formatUnits(BigInt(decrypted), DECIMALS) }));
      updateBanner('Decrypted balance refreshed.');
    } catch (err) {
      updateError(err instanceof Error ? err.message : 'Failed to decrypt balance.');
    } finally {
      setIsDecrypting((prev) => ({ ...prev, [token]: false }));
    }
  };

  const ensureOperator = async (token: TokenKey) => {
    const signerInstance = await signer;
    if (!signerInstance) {
      throw new Error('Connect your wallet first.');
    }
    const contractConfig = token === 'wrapUsdt' ? CONTRACTS.wrapUsdt : CONTRACTS.wrapZama;
    const contract = new Contract(contractConfig.address, contractConfig.abi, signerInstance);
    const isApproved =
      token === 'wrapUsdt' ? (usdtOperator.data as boolean | undefined) : (zamaOperator.data as boolean | undefined);
    if (isApproved) return;

    const expiry = Math.floor(Date.now() / 1000) + 7 * 24 * 60 * 60;
    const tx = await contract.setOperator(CONTRACTS.veiledSwap.address, expiry);
    await tx.wait();
  };

  const handleEnsureOperator = async (token: TokenKey) => {
    if (!hasDeployedContracts) {
      updateError('Deploy contracts to Sepolia and update addresses before setting operators.');
      return;
    }
    try {
      updateBanner('Setting operator approval...');
      await ensureOperator(token);
      if (token === 'wrapUsdt') {
        await usdtOperator.refetch?.();
      } else {
        await zamaOperator.refetch?.();
      }
      updateBanner('Operator approval ready.');
    } catch (err) {
      updateError(err instanceof Error ? err.message : 'Failed to set operator.');
    }
  };

  const handleMint = async (token: TokenKey) => {
    if (!address) {
      updateError('Connect your wallet to mint demo tokens.');
      return;
    }
    if (!hasDeployedContracts) {
      updateError('Deploy contracts to Sepolia and update addresses before minting.');
      return;
    }
    const signerInstance = await signer;
    if (!signerInstance) {
      updateError('Unable to load signer.');
      return;
    }

    try {
      setIsMinting((prev) => ({ ...prev, [token]: true }));
      const contractConfig = token === 'wrapUsdt' ? CONTRACTS.wrapUsdt : CONTRACTS.wrapZama;
      const contract = new Contract(contractConfig.address, contractConfig.abi, signerInstance);
      const mintAmount = token === 'wrapUsdt' ? parseUnits('500', DECIMALS) : parseUnits('50', DECIMALS);
      const tx = await contract.mint(address, mintAmount);
      await tx.wait();
      if (token === 'wrapUsdt') {
        await usdtBalance.refetch?.();
      } else {
        await zamaBalance.refetch?.();
      }
      updateBanner('Minted fresh encrypted tokens to your wallet.');
    } catch (err) {
      updateError(err instanceof Error ? err.message : 'Mint failed.');
    } finally {
      setIsMinting((prev) => ({ ...prev, [token]: false }));
    }
  };

  const handleSwap = async () => {
    if (!address) {
      updateError('Connect your wallet before swapping.');
      return;
    }
    if (!instance) {
      updateError('Encryption service is still initializing.');
      return;
    }
    const signerInstance = await signer;
    if (!signerInstance) {
      updateError('Unable to load signer.');
      return;
    }

    let parsedAmount: bigint;
    try {
      parsedAmount = parseUnits(amount, DECIMALS);
    } catch {
      updateError('Enter a valid amount using numbers only.');
      return;
    }

    if (parsedAmount <= 0) {
      updateError('Amount must be greater than zero.');
      return;
    }

    try {
      setIsSwapping(true);
      updateBanner('Encrypting amount...');
      await ensureOperator(direction === 'usdtToZama' ? 'wrapUsdt' : 'wrapZama');

      const encrypted = await instance
        .createEncryptedInput(CONTRACTS.veiledSwap.address, address)
        .add64(parsedAmount)
        .encrypt();

      const swapContract = new Contract(CONTRACTS.veiledSwap.address, CONTRACTS.veiledSwap.abi, signerInstance);
      const tx =
        direction === 'usdtToZama'
          ? await swapContract.swapUsdtForZama(encrypted.handles[0], encrypted.inputProof)
          : await swapContract.swapZamaForUsdt(encrypted.handles[0], encrypted.inputProof);

      updateBanner('Submitting transaction...');
      await tx.wait();

      setBanner(`Swap confirmed: ${tx.hash}`);
      await Promise.all([
        usdtBalance.refetch?.(),
        zamaBalance.refetch?.(),
        usdtOperator.refetch?.(),
        zamaOperator.refetch?.(),
      ]);
    } catch (err) {
      updateError(err instanceof Error ? err.message : 'Swap failed.');
    } finally {
      setIsSwapping(false);
    }
  };

  const rateCopy = '1 wZama = 10 wUSDT';
  const swapFromLabel = direction === 'usdtToZama' ? 'wUSDT' : 'wZama';
  const swapToLabel = direction === 'usdtToZama' ? 'wZama' : 'wUSDT';

  return (
    <div className="page-shell">
      <Header />
      <main className="page-body">
        <section className="hero-card">
          <div>
            <p className="hero-kicker">Homomorphic swaps</p>
            <h2 className="hero-title">Swap without revealing your balances.</h2>
            <p className="hero-copy">
              wUSDT and wZama stay encrypted end-to-end. Set an operator approval once, then trade at the fixed 1:10 rate.
            </p>
            <div className="hero-meta">
              <div className="pill">Rate: {rateCopy}</div>
              <div className="pill">
                Swap contract: {hasDeployedContracts ? `${CONTRACTS.veiledSwap.address.slice(0, 8)}…` : 'not set'}
              </div>
              {!hasDeployedContracts && <div className="pill warning">Deploy to Sepolia to activate UI</div>}
            </div>
          </div>
          <div className="hero-status">
            <div className="status-dot active" />
            <span>{isZamaLoading ? 'Connecting to relayer…' : 'Relayer ready'}</span>
          </div>
        </section>

        <section className="grid">
          <div className="panel swap-panel">
            <div className="panel-header">
              <div>
                <p className="eyebrow">Swap</p>
                <h3>Encrypted swap desk</h3>
              </div>
              <div className="mode-toggle">
                <button
                  className={direction === 'usdtToZama' ? 'toggle active' : 'toggle'}
                  onClick={() => setDirection('usdtToZama')}
                >
                  wUSDT → wZama
                </button>
                <button
                  className={direction === 'zamaToUsdt' ? 'toggle active' : 'toggle'}
                  onClick={() => setDirection('zamaToUsdt')}
                >
                  wZama → wUSDT
                </button>
              </div>
            </div>

            <div className="input-stack">
              <label>Amount in {swapFromLabel}</label>
              <input
                className="input"
                placeholder="0.0"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
              <p className="hint">Estimated receive: {estimatedOutput} {swapToLabel}</p>
            </div>

            <div className="actions">
              <button className="primary" disabled={isSwapping || !isConnected} onClick={handleSwap}>
                {isSwapping ? 'Swapping...' : `Swap to ${swapToLabel}`}
              </button>
            </div>

            <p className="hint">Operator status: wUSDT {String(usdtOperator.data ?? false)} / wZama {String(zamaOperator.data ?? false)}</p>
            {banner && <div className="banner success">{banner}</div>}
            {error && <div className="banner error">{error}</div>}
            {zamaError && <div className="banner error">{zamaError}</div>}
          </div>

          <div className="panel balances-panel">
            <div className="panel-header">
              <div>
                <p className="eyebrow">Balances</p>
                <h3>Your encrypted balances</h3>
              </div>
            </div>

            <div className="balance-grid">
              {(['wrapUsdt', 'wrapZama'] as TokenKey[]).map((token) => {
                const encrypted = token === 'wrapUsdt' ? (usdtBalance.data as string | undefined) : (zamaBalance.data as string | undefined);
                const decrypted = clearBalances[token];
                const operatorStatus = token === 'wrapUsdt' ? (usdtOperator.data as boolean | undefined) : (zamaOperator.data as boolean | undefined);

                return (
                  <div className="balance-card" key={token}>
                    <div className="balance-header">
                      <div className="badge" style={{ background: TOKEN_COPY[token].accent }}>
                        {TOKEN_COPY[token].name[0]}
                      </div>
                      <div>
                        <p className="balance-title">{TOKEN_COPY[token].name}</p>
                        <p className="balance-desc">{TOKEN_COPY[token].description}</p>
                      </div>
                    </div>
                    <div className="balance-value">{decrypted ? `${decrypted} ${CONTRACTS[token].label}` : 'Encrypted'}</div>
                    <p className="encrypted-hash">{formatEncrypted(encrypted)}</p>
                    <div className="card-actions">
                      <button
                        className="ghost"
                        onClick={() => handleDecrypt(token)}
                        disabled={!!isDecrypting[token] || !isConnected}
                      >
                        {isDecrypting[token] ? 'Decrypting...' : 'Decrypt balance'}
                      </button>
                      <button className="ghost" onClick={() => handleEnsureOperator(token)} disabled={!isConnected}>
                        {operatorStatus ? 'Operator set' : 'Enable spending'}
                      </button>
                      <button
                        className="ghost mint"
                        onClick={() => handleMint(token)}
                        disabled={!isConnected || !!isMinting[token]}
                      >
                        {isMinting[token] ? 'Minting...' : 'Mint demo'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
