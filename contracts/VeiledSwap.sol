// SPDX-License-Identifier: BSD-3-Clause-Clear
pragma solidity ^0.8.27;

import {ZamaEthereumConfig} from "@fhevm/solidity/config/ZamaConfig.sol";
import {FHE, euint64, externalEuint64} from "@fhevm/solidity/lib/FHE.sol";

import {WrapUSDT} from "./WrapUSDT.sol";
import {WrapZama} from "./WrapZama.sol";

/// @title VeiledSwap
/// @notice Simple swap contract for exchanging wUSDT and wZama at a fixed 1:10 rate
/// @dev All balances remain confidential thanks to ERC7984 tokens and FHE operations.
contract VeiledSwap is ZamaEthereumConfig {
    enum SwapDirection {
        UsdtToZama,
        ZamaToUsdt
    }

    WrapUSDT public immutable wrapUsdt;
    WrapZama public immutable wrapZama;

    uint64 public constant USDT_PER_ZAMA = 10;

    event SwapExecuted(address indexed user, SwapDirection direction, euint64 inputAmount, euint64 outputAmount);

    constructor(address wrapUsdtAddress, address wrapZamaAddress) {
        require(wrapUsdtAddress != address(0) && wrapZamaAddress != address(0), "Invalid token address");
        wrapUsdt = WrapUSDT(wrapUsdtAddress);
        wrapZama = WrapZama(wrapZamaAddress);
    }

    /// @notice Swap wUSDT for wZama using an encrypted amount
    /// @param encryptedUsdtAmount Encrypted wUSDT amount to spend
    /// @param inputProof Zama input proof generated alongside the ciphertext handle
    /// @return encryptedReceived Encrypted wZama amount sent back to the caller
    function swapUsdtForZama(
        externalEuint64 encryptedUsdtAmount,
        bytes calldata inputProof
    ) external returns (euint64 encryptedReceived) {
        euint64 spendableUsdt = FHE.fromExternal(encryptedUsdtAmount, inputProof);
        FHE.allow(spendableUsdt, address(wrapUsdt));
        FHE.allow(spendableUsdt, address(this));

        euint64 pulledUsdt = wrapUsdt.confidentialTransferFrom(msg.sender, address(this), spendableUsdt);

        euint64 zamaToSend = FHE.div(pulledUsdt, USDT_PER_ZAMA);
        FHE.allow(zamaToSend, address(wrapZama));
        FHE.allow(zamaToSend, msg.sender);
        encryptedReceived = wrapZama.confidentialTransfer(msg.sender, zamaToSend);

        emit SwapExecuted(msg.sender, SwapDirection.UsdtToZama, pulledUsdt, encryptedReceived);
    }

    /// @notice Swap wZama for wUSDT using an encrypted amount
    /// @param encryptedZamaAmount Encrypted wZama amount to spend
    /// @param inputProof Zama input proof generated alongside the ciphertext handle
    /// @return encryptedReceived Encrypted wUSDT amount sent back to the caller
    function swapZamaForUsdt(
        externalEuint64 encryptedZamaAmount,
        bytes calldata inputProof
    ) external returns (euint64 encryptedReceived) {
        euint64 spendableZama = FHE.fromExternal(encryptedZamaAmount, inputProof);
        FHE.allow(spendableZama, address(wrapZama));
        FHE.allow(spendableZama, address(this));

        euint64 pulledZama = wrapZama.confidentialTransferFrom(msg.sender, address(this), spendableZama);

        euint64 usdtToSend = FHE.mul(pulledZama, USDT_PER_ZAMA);
        FHE.allow(usdtToSend, address(wrapUsdt));
        FHE.allow(usdtToSend, msg.sender);
        encryptedReceived = wrapUsdt.confidentialTransfer(msg.sender, usdtToSend);

        emit SwapExecuted(msg.sender, SwapDirection.ZamaToUsdt, pulledZama, encryptedReceived);
    }

    /// @notice Returns the token pair and current fixed rate
    /// @return usdt Address of wUSDT
    /// @return zama Address of wZama
    /// @return usdtPerZama Fixed rate (10 wUSDT per 1 wZama)
    function getSwapInfo() external view returns (address usdt, address zama, uint64 usdtPerZama) {
        return (address(wrapUsdt), address(wrapZama), USDT_PER_ZAMA);
    }
}
