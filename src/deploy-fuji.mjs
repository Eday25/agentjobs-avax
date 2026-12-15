// Deploy + demo lifecycle on Avalanche Fuji (43113). Needs Fuji AVAX faucet first.
// Keys: .keys/buyer.json + .keys/worker.json ({privateKey}) chmod 600, gitignored.
import { ethers } from "ethers"; import { readFileSync, writeFileSync } from "node:fs";
const rpc = process.env.FUJI_RPC || "https://api.avax-test.network/ext/bc/C/rpc";
const provider = new ethers.JsonRpcProvider(rpc, 43113);
const load = n => new ethers.Wallet(JSON.parse(readFileSync(new URL(`../.keys/${n}.json`, import.meta.url),"utf8")).privateKey, provider);
const buyer = load("buyer"), worker = load("worker");
const buyerBal = await provider.getBalance(buyer.address);
console.log("buyer", buyer.address, ethers.formatEther(buyerBal), "AVAX");
if (buyerBal === 0n) { console.error("No Fuji AVAX yet — claim faucet first."); process.exit(1); }
// Fund worker gas from buyer (small faucets may only drip ~0.02 AVAX total).
const workerBal = await provider.getBalance(worker.address);
if (workerBal < ethers.parseEther("0.005")) {
  const fund = buyerBal / 5n;
  const ftx = await buyer.sendTransaction({ to: worker.address, value: fund });
  console.log("fund worker", ethers.formatEther(fund), (await ftx.wait()).hash);
}
const demoValue = buyerBal >= ethers.parseEther("0.2") ? ethers.parseEther("0.05") : buyerBal / 4n;
const art = JSON.parse(readFileSync(new URL("../artifacts/AgentJobs.json", import.meta.url),"utf8"));
const c = await new ethers.ContractFactory(art.abi, art.bytecode, buyer).deploy(); await c.waitForDeployment();
const addr = await c.getAddress(); console.log("AgentJobs", addr);
const deadline = Math.floor(Date.now()/1000)+86400;
let tx = await c.postJob(deadline, ethers.keccak256(ethers.toUtf8Bytes("demo: summarize Avalanche docs")), {value: demoValue});
console.log("post", (await tx.wait()).hash);
tx = await c.connect(worker).claimJob(1); console.log("claim", (await tx.wait()).hash);
tx = await c.connect(worker).submitProof(1, ethers.keccak256(ethers.toUtf8Bytes("demo proof"))); console.log("proof", (await tx.wait()).hash);
tx = await c.release(1); console.log("release", (await tx.wait()).hash);
console.log("reputation", await c.completedJobs(worker.address), ethers.formatEther(await c.totalEarned(worker.address)));
writeFileSync(new URL("../deployment.json", import.meta.url), JSON.stringify({network:"fuji",chainId:43113,contract:addr},null,2));
