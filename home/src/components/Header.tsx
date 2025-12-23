import { ConnectButton } from '@rainbow-me/rainbowkit';
import '../styles/Header.css';

export function Header() {
  return (
    <header className="header">
      <div className="header-inner">
        <div className="brand">
          <div className="brand-mark">V</div>
          <div>
            <p className="eyebrow">Veiled DEX</p>
            <h1 className="headline">Confidential swaps on Sepolia</h1>
          </div>
        </div>
        <ConnectButton showBalance={false} />
      </div>
    </header>
  );
}
