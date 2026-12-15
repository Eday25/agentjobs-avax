import solc from "solc";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";

const files = ["AgentJobs.sol"];
const input = {
  language: "Solidity",
  sources: Object.fromEntries(files.map(f => [f, { content: readFileSync(new URL(`../contracts/${f}`, import.meta.url), "utf8") }])),
  settings: { optimizer: { enabled: true, runs: 200 }, outputSelection: { "*": { "*": ["abi", "evm.bytecode.object"] } } },
};
const out = JSON.parse(solc.compile(JSON.stringify(input)));
const errors = (out.errors || []).filter(e => e.severity === "error");
if (errors.length) { console.error(errors.map(e => e.formattedMessage).join("\n")); process.exit(1); }
mkdirSync(new URL("../artifacts", import.meta.url), { recursive: true });
for (const f of files) {
  for (const [name, c] of Object.entries(out.contracts[f])) {
    writeFileSync(new URL(`../artifacts/${name}.json`, import.meta.url),
      JSON.stringify({ abi: c.abi, bytecode: "0x" + c.evm.bytecode.object }, null, 2));
    console.log(name, "bytecode bytes:", c.evm.bytecode.object.length / 2);
  }
}
