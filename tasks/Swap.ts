import { FhevmType } from "@fhevm/hardhat-plugin";
import { task } from "hardhat/config";
import type { TaskArguments } from "hardhat/types";
import { parseUnits } from "ethers";

function ensureCliNetwork(networkName: string) {
  if (networkName !== "localhost" && networkName !== "sepolia") {
    throw new Error(`The fhevm CLI works on localhost or sepolia. Current network: ${networkName}`);
  }
}

task("task:addresses", "Print deployed contract addresses").setAction(async (_args, hre) => {
  const wrapUsdt = await hre.deployments.get("WrapUSDT");
  const wrapZama = await hre.deployments.get("WrapZama");
  const swap = await hre.deployments.get("VeiledSwap");

  console.log(`WrapUSDT: ${wrapUsdt.address}`);
  console.log(`WrapZama: ${wrapZama.address}`);
  console.log(`VeiledSwap: ${swap.address}`);
});

task("task:decrypt-balances", "Decrypt balances for the first signer")
  .addOptionalParam("user", "Address to decrypt balances for")
  .setAction(async (taskArguments: TaskArguments, hre) => {
    const { ethers, deployments, fhevm } = hre;

    ensureCliNetwork(hre.network.name);
    await fhevm.initializeCLIApi();

    const wrapUsdt = await deployments.get("WrapUSDT");
    const wrapZama = await deployments.get("WrapZama");

    const targetAddress =
      (taskArguments.user as string | undefined) ?? (await ethers.getSigners())[0].address;

    const signer = await ethers.getSigner(targetAddress);
    const usdt = await ethers.getContractAt("WrapUSDT", wrapUsdt.address);
    const zama = await ethers.getContractAt("WrapZama", wrapZama.address);

    const encryptedUsdt = await usdt.confidentialBalanceOf(targetAddress);
    const encryptedZama = await zama.confidentialBalanceOf(targetAddress);

    if (encryptedUsdt !== ethers.ZeroHash) {
      const clearUsdt = await fhevm.userDecryptEuint(
        FhevmType.euint64,
        encryptedUsdt,
        wrapUsdt.address,
        signer
      );
      console.log(`wUSDT balance: ${clearUsdt} (encrypted: ${encryptedUsdt})`);
    } else {
      console.log(`wUSDT balance: 0 (encrypted: ${encryptedUsdt})`);
    }

    if (encryptedZama !== ethers.ZeroHash) {
      const clearZama = await fhevm.userDecryptEuint(
        FhevmType.euint64,
        encryptedZama,
        wrapZama.address,
        signer
      );
      console.log(`wZama balance: ${clearZama} (encrypted: ${encryptedZama})`);
    } else {
      console.log(`wZama balance: 0 (encrypted: ${encryptedZama})`);
    }
  });

task("task:swap-usdt", "Swap wUSDT for wZama at the fixed rate")
  .addParam("amount", "wUSDT amount in tokens (e.g. 100.5)")
  .setAction(async (taskArguments: TaskArguments, hre) => {
    const { ethers, deployments, fhevm } = hre;

    ensureCliNetwork(hre.network.name);
    await fhevm.initializeCLIApi();

    const signer = (await ethers.getSigners())[0];
    const swapDeployment = await deployments.get("VeiledSwap");
    const usdtDeployment = await deployments.get("WrapUSDT");

    const swap = await ethers.getContractAt("VeiledSwap", swapDeployment.address);
    const wrapUsdt = await ethers.getContractAt("WrapUSDT", usdtDeployment.address);

    const parsedAmount = parseUnits(taskArguments.amount as string, 6);
    const expiry = Math.floor(Date.now() / 1000) + 24 * 60 * 60;
    await (await wrapUsdt.connect(signer).setOperator(swapDeployment.address, expiry)).wait();

    const encryptedValue = await fhevm
      .createEncryptedInput(swapDeployment.address, signer.address)
      .add64(parsedAmount)
      .encrypt();

    const tx = await swap
      .connect(signer)
      .swapUsdtForZama(encryptedValue.handles[0], encryptedValue.inputProof);
    await tx.wait();

    console.log(
      `Swapped ${taskArguments.amount} wUSDT -> wZama via ${swapDeployment.address} tx=${tx.hash}`
    );
  });

task("task:swap-zama", "Swap wZama for wUSDT at the fixed rate")
  .addParam("amount", "wZama amount in tokens (e.g. 10)")
  .setAction(async (taskArguments: TaskArguments, hre) => {
    const { ethers, deployments, fhevm } = hre;

    ensureCliNetwork(hre.network.name);
    await fhevm.initializeCLIApi();

    const signer = (await ethers.getSigners())[0];
    const swapDeployment = await deployments.get("VeiledSwap");
    const zamaDeployment = await deployments.get("WrapZama");

    const swap = await ethers.getContractAt("VeiledSwap", swapDeployment.address);
    const wrapZama = await ethers.getContractAt("WrapZama", zamaDeployment.address);

    const parsedAmount = parseUnits(taskArguments.amount as string, 6);
    const expiry = Math.floor(Date.now() / 1000) + 24 * 60 * 60;
    await (await wrapZama.connect(signer).setOperator(swapDeployment.address, expiry)).wait();

    const encryptedValue = await fhevm
      .createEncryptedInput(swapDeployment.address, signer.address)
      .add64(parsedAmount)
      .encrypt();

    const tx = await swap
      .connect(signer)
      .swapZamaForUsdt(encryptedValue.handles[0], encryptedValue.inputProof);
    await tx.wait();

    console.log(
      `Swapped ${taskArguments.amount} wZama -> wUSDT via ${swapDeployment.address} tx=${tx.hash}`
    );
  });
