import { expect } from "chai";
import { HardhatEthersSigner } from "@nomicfoundation/hardhat-ethers/signers";
import { ethers, fhevm } from "hardhat";
import { FhevmType } from "@fhevm/hardhat-plugin";
import { parseUnits } from "ethers";
import {
  VeiledSwap,
  VeiledSwap__factory,
  WrapUSDT,
  WrapUSDT__factory,
  WrapZama,
  WrapZama__factory,
} from "../types";

type Signers = {
  alice: HardhatEthersSigner;
  bob: HardhatEthersSigner;
};

describe("VeiledSwap", function () {
  let signers: Signers;
  let wrapUsdt: WrapUSDT;
  let wrapZama: WrapZama;
  let swap: VeiledSwap;
  let swapAddress: string;
  const unit = parseUnits("1", 6);

  before(async function () {
    const [alice, bob] = await ethers.getSigners();
    signers = { alice, bob };
  });

  beforeEach(async function () {
    if (!fhevm.isMock) {
      console.warn(`Tests require the local FHEVM mock. Skipping on public networks.`);
      this.skip();
    }

    const wrapUsdtFactory = (await ethers.getContractFactory("WrapUSDT")) as WrapUSDT__factory;
    const wrapZamaFactory = (await ethers.getContractFactory("WrapZama")) as WrapZama__factory;
    const swapFactory = (await ethers.getContractFactory("VeiledSwap")) as VeiledSwap__factory;

    wrapUsdt = (await wrapUsdtFactory.deploy()) as WrapUSDT;
    wrapZama = (await wrapZamaFactory.deploy()) as WrapZama;
    swap = (await swapFactory.deploy(await wrapUsdt.getAddress(), await wrapZama.getAddress())) as VeiledSwap;
    swapAddress = await swap.getAddress();

    const userUsdt = 500n * unit;
    const userZama = 50n * unit;
    const poolUsdt = 20_000n * unit;
    const poolZama = 2_000n * unit;

    await (await wrapUsdt.mint(signers.alice.address, userUsdt)).wait();
    await (await wrapZama.mint(signers.alice.address, userZama)).wait();
    await (await wrapUsdt.mint(swapAddress, poolUsdt)).wait();
    await (await wrapZama.mint(swapAddress, poolZama)).wait();
  });

  async function decryptBalance(token: WrapUSDT | WrapZama, owner: HardhatEthersSigner) {
    const encrypted = await token.confidentialBalanceOf(owner.address);
    if (encrypted === ethers.ZeroHash) {
      return 0n;
    }

    const typeName = FhevmType.euint64;
    return fhevm.userDecryptEuint(typeName, encrypted, await token.getAddress(), owner);
  }

  it("swaps wUSDT for wZama at 10:1", async function () {
    const amountUsdt = 120n * unit;
    const expiry = Math.floor(Date.now() / 1000) + 60 * 60;
    await (await wrapUsdt.connect(signers.alice).setOperator(swapAddress, expiry)).wait();

    const encryptedValue = await fhevm
      .createEncryptedInput(swapAddress, signers.alice.address)
      .add64(amountUsdt)
      .encrypt();

    const tx = await swap
      .connect(signers.alice)
      .swapUsdtForZama(encryptedValue.handles[0], encryptedValue.inputProof);
    await tx.wait();

    const clearZama = await decryptBalance(wrapZama, signers.alice);
    const clearUsdt = await decryptBalance(wrapUsdt, signers.alice);

    expect(clearUsdt).to.equal(500n * unit - amountUsdt);
    expect(clearZama).to.equal(50n * unit + 12n * unit);
  });

  it("swaps wZama for wUSDT at 1:10", async function () {
    const amountZama = 15n * unit;
    const expiry = Math.floor(Date.now() / 1000) + 60 * 60;
    await (await wrapZama.connect(signers.alice).setOperator(swapAddress, expiry)).wait();

    const encryptedValue = await fhevm
      .createEncryptedInput(swapAddress, signers.alice.address)
      .add64(amountZama)
      .encrypt();

    const tx = await swap
      .connect(signers.alice)
      .swapZamaForUsdt(encryptedValue.handles[0], encryptedValue.inputProof);
    await tx.wait();

    const clearZama = await decryptBalance(wrapZama, signers.alice);
    const clearUsdt = await decryptBalance(wrapUsdt, signers.alice);

    expect(clearZama).to.equal(50n * unit - amountZama);
    expect(clearUsdt).to.equal(500n * unit + 150n * unit);
  });
});
