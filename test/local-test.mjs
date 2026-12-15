import Ganache from "ganache"; import { ethers } from "ethers";
import { readFileSync } from "node:fs"; import assert from "node:assert";
const server = Ganache.server({ logging:{quiet:true} }); await server.listen(0);
const provider = new ethers.JsonRpcProvider(`http://127.0.0.1:${server.address().port}`);
const [buyer, worker, other] = await Promise.all([0,1,2].map(i=>provider.getSigner(i)));
const art = JSON.parse(readFileSync(new URL("../artifacts/AgentJobs.json", import.meta.url),"utf8"));
const c = await new ethers.ContractFactory(art.abi, art.bytecode, buyer).deploy(); await c.waitForDeployment();
const deadline = Math.floor(Date.now()/1000)+3600;
const spec = ethers.keccak256(ethers.toUtf8Bytes("research Avalanche L1s"));
await (await c.postJob(deadline, spec, {value: ethers.parseEther("0.5")})).wait();
assert.equal(await c.jobCount(), 1n);
await assert.rejects(c.claimJob(1)); // buyer cannot claim own job
await (await c.connect(worker).claimJob(1)).wait();
await assert.rejects(c.connect(other).submitProof(1, spec)); // only worker
await (await c.connect(worker).submitProof(1, ethers.keccak256(ethers.toUtf8Bytes("proof")))).wait();
const bal=async a=>BigInt(await provider.send("eth_getBalance",[a,"latest"])); const before = await bal(await worker.getAddress());
await (await c.release(1)).wait();
assert.equal(await bal(await worker.getAddress()), before + ethers.parseEther("0.5"));
assert.equal(await c.completedJobs(await worker.getAddress()), 1n);
assert.equal(await c.totalEarned(await worker.getAddress()), ethers.parseEther("0.5"));
// refund path
await (await c.postJob(deadline, spec, {value: ethers.parseEther("0.25")})).wait();
await provider.send("evm_increaseTime",[7200]); await provider.send("evm_mine",[]);
const bb = await bal(await buyer.getAddress());
const tx = await c.refund(2); const rc = await tx.wait();
const gas = rc.gasUsed * rc.gasPrice;
assert.equal(await bal(await buyer.getAddress()), bb + ethers.parseEther("0.25") - gas);
console.log("ALL TESTS PASS: post→claim→proof→release+reputation, buyer-claim & wrong-worker rejected, refund");
await server.close(); process.exit(0);
