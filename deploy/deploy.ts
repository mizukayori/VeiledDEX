import { DeployFunction } from "hardhat-deploy/types";
import { HardhatRuntimeEnvironment } from "hardhat/types";

const func: DeployFunction = async function (hre: HardhatRuntimeEnvironment) {
  const signer = (await hre.ethers.getSigners())[0];
  if (!signer) {
    throw new Error("Missing deployer account. Please set PRIVATE_KEY in your .env file.");
  }
  const deployer = await signer.getAddress();

  if (hre.fhevm && (hre.network.name === "localhost" || hre.network.name === "sepolia")) {
    await hre.fhevm.initializeCLIApi();
  }
  const { deploy } = hre.deployments;

  const deployedWrapUsdt = await deploy("WrapUSDT", {
    from: deployer,
    log: true,
  });

  const deployedWrapZama = await deploy("WrapZama", {
    from: deployer,
    log: true,
  });

  const deployedSwap = await deploy("VeiledSwap", {
    from: deployer,
    args: [deployedWrapUsdt.address, deployedWrapZama.address],
    log: true,
  });

  const wrapUsdt = await hre.ethers.getContractAt("WrapUSDT", deployedWrapUsdt.address, signer);
  const wrapZama = await hre.ethers.getContractAt("WrapZama", deployedWrapZama.address, signer);

  const unit = 1_000_000n;
  const userUsdt = 200_000n * unit;
  const userZama = 25_000n * unit;
  const poolUsdt = 1_000_000n * unit;
  const poolZama = 100_000n * unit;

  const shouldSeed = hre.network.name === "localhost" || hre.network.name === "sepolia";
  if (shouldSeed) {
    await (await wrapUsdt.mint(deployer, userUsdt)).wait();
    await (await wrapZama.mint(deployer, userZama)).wait();
    await (await wrapUsdt.mint(deployedSwap.address, poolUsdt)).wait();
    await (await wrapZama.mint(deployedSwap.address, poolZama)).wait();
  } else {
    console.log(`Skipping faucet mints on network ${hre.network.name}`);
  }

  console.log(`WrapUSDT: ${deployedWrapUsdt.address}`);
  console.log(`WrapZama: ${deployedWrapZama.address}`);
  console.log(`VeiledSwap: ${deployedSwap.address}`);
};
export default func;
func.id = "deploy_veiled_swap"; // id required to prevent reexecution
func.tags = ["WrapUSDT", "WrapZama", "VeiledSwap"];
