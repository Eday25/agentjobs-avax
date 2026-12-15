// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;
/// @title AgentJobs — open agent job board + escrow on Avalanche
/// @notice Buyer posts a job escrowing native AVAX; any worker agent claims it,
/// submits a proof hash, buyer releases. Reputation accrues on-chain per
/// completed job. Avalanche C-Chain: sub-second finality + low fees make
/// $0.10-$50 agent jobs economic; ICM/Teleporter-ready design for L1 jobs.
contract AgentJobs {
    enum State { Open, Claimed, Submitted, Released, Refunded, Cancelled }
    struct Job { address buyer; address worker; uint256 amount; uint64 deadline; bytes32 specHash; bytes32 proofHash; State state; }
    uint256 public jobCount;
    mapping(uint256 => Job) public jobs;
    mapping(address => uint256) public completedJobs;
    mapping(address => uint256) public totalEarned;
    event JobPosted(uint256 indexed id, address indexed buyer, uint256 amount, uint64 deadline, bytes32 specHash);
    event JobClaimed(uint256 indexed id, address indexed worker);
    event ProofSubmitted(uint256 indexed id, bytes32 proofHash);
    event JobReleased(uint256 indexed id, address indexed worker, uint256 amount);
    event JobRefunded(uint256 indexed id, address indexed buyer, uint256 amount);
    function postJob(uint64 deadline, bytes32 specHash) external payable returns (uint256 id) {
        require(msg.value > 0, "amount=0"); require(deadline > block.timestamp, "deadline past");
        id = ++jobCount;
        jobs[id] = Job(msg.sender, address(0), msg.value, deadline, specHash, bytes32(0), State.Open);
        emit JobPosted(id, msg.sender, msg.value, deadline, specHash);
    }
    function claimJob(uint256 id) external {
        Job storage j = jobs[id];
        require(j.state == State.Open, "not open"); require(msg.sender != j.buyer, "buyer cannot claim");
        require(block.timestamp <= j.deadline, "deadline passed");
        j.worker = msg.sender; j.state = State.Claimed; emit JobClaimed(id, msg.sender);
    }
    function submitProof(uint256 id, bytes32 proofHash) external {
        Job storage j = jobs[id];
        require(j.state == State.Claimed, "not claimed"); require(msg.sender == j.worker, "only worker");
        require(block.timestamp <= j.deadline, "deadline passed"); require(proofHash != bytes32(0), "proof=0");
        j.proofHash = proofHash; j.state = State.Submitted; emit ProofSubmitted(id, proofHash);
    }
    function release(uint256 id) external {
        Job storage j = jobs[id];
        require(j.state == State.Submitted, "not submitted"); require(msg.sender == j.buyer, "only buyer");
        j.state = State.Released; completedJobs[j.worker]++; totalEarned[j.worker] += j.amount;
        (bool ok,) = j.worker.call{value: j.amount}(""); require(ok, "pay failed");
        emit JobReleased(id, j.worker, j.amount);
    }
    function refund(uint256 id) external {
        Job storage j = jobs[id];
        require(j.state == State.Open || j.state == State.Claimed || j.state == State.Submitted, "not refundable");
        require(msg.sender == j.buyer, "only buyer"); require(block.timestamp > j.deadline, "deadline not passed");
        j.state = State.Refunded;
        (bool ok,) = j.buyer.call{value: j.amount}(""); require(ok, "pay failed");
        emit JobRefunded(id, j.buyer, j.amount);
    }
    function cancel(uint256 id) external {
        Job storage j = jobs[id];
        require(j.state == State.Open, "not open"); require(msg.sender == j.buyer, "only buyer");
        j.state = State.Cancelled;
        (bool ok,) = j.buyer.call{value: j.amount}(""); require(ok, "pay failed");
    }
}
