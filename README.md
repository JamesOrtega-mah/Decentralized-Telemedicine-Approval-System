# MediApprove: Decentralized Telemedicine Approval System

## Overview

MediApprove is a Web3 project built on the Stacks blockchain using Clarity smart contracts. It provides a tamper-proof, blockchain-based record of approvals for virtual doctor visits, enabling worldwide acceptance and verification. This solves real-world problems in telemedicine, such as:

- **Fraud and Tampering**: Traditional medical approvals can be forged or altered, leading to unauthorized access to services or insurance fraud.
- **Cross-Border Barriers**: Patients traveling or seeking international care often face delays in verifying approvals due to incompatible systems or lack of trust between jurisdictions.
- **Accessibility and Efficiency**: Rural or underserved populations struggle with in-person approvals; MediApprove enables secure, remote issuance and instant global verification.
- **Privacy and Control**: Patients own their approval data on-chain, reducing reliance on centralized health records that are vulnerable to breaches.
- **Compliance and Auditing**: Regulators and insurers can verify approvals without intermediaries, ensuring adherence to laws like HIPAA or GDPR equivalents.

By leveraging blockchain's immutability, MediApprove ensures approvals are issued by verified doctors, stored securely, and verifiable by anyone worldwide. The system uses a utility token (MAP Token) for incentives, such as rewarding doctors for timely approvals or patients for maintaining health records.

The project consists of 6 core smart contracts written in Clarity, emphasizing security, clarity (pun intended), and post-condition checks to prevent exploits. No external oracles are used initially to keep it trust-minimized; future iterations could integrate them for off-chain data.

## Architecture

MediApprove operates on Stacks, benefiting from Bitcoin's security via Proof-of-Transfer (PoX). Users interact via a dApp (not included in this repo, but can be built with Stacks.js). Key flows:

1. **Registration**: Patients and doctors register with verifiable credentials (e.g., doctor licenses hashed on-chain).
2. **Approval Issuance**: Verified doctors issue approvals for virtual visits, linking to patient IDs.
3. **Verification**: Any party (e.g., clinics, insurers) queries the blockchain to confirm approval validity.
4. **Governance**: Community votes on updates, like adding new verification standards.
5. **Token Utility**: MAP tokens handle fees and incentives.
6. **Auditing**: Immutable logs for compliance reviews.

## Smart Contracts

All contracts are written in Clarity, Stacks' smart contract language, which prioritizes predictability and security through functional programming and explicit post-conditions. Contracts are modular, with clear interfaces for composability.

### 1. UserRegistry.clar
- **Purpose**: Manages registration and verification of users (patients and doctors). Stores hashed identities and roles to protect privacy.
- **Key Functions**:
  - `register-user`: Registers a principal as a patient or doctor, requiring a proof hash (e.g., license for doctors).
  - `verify-doctor`: Checks if a principal is a verified doctor.
  - `update-profile`: Allows users to update non-critical info with post-conditions ensuring immutability of core data.
- **Real-World Impact**: Prevents unauthorized entities from issuing approvals, solving impersonation fraud in telemedicine.
- **Security**: Post-conditions enforce that only the owner can update their profile; role assignments are one-time.

### 2. ApprovalIssuer.clar
- **Purpose**: Handles the creation and storage of virtual visit approvals. Approvals are NFTs representing tamper-proof records.
- **Key Functions**:
  - `issue-approval`: Called by verified doctors; mints an approval NFT with details like visit type, expiration, and patient principal.
  - `revoke-approval`: Allows doctors or governance to revoke invalid approvals (e.g., due to error), but logs the action immutably.
  - `get-approval-details`: Public read-only function to fetch approval metadata.
- **Real-World Impact**: Enables instant, global acceptance of approvals, reducing delays in cross-border care and solving paperwork inefficiencies.
- **Security**: Requires caller to be a verified doctor from UserRegistry; post-conditions check NFT uniqueness and expiration validity.

### 3. ApprovalVerifier.clar
- **Purpose**: Provides verification logic for approvals, allowing third parties to confirm validity without trusting intermediaries.
- **Key Functions**:
  - `verify-approval`: Takes an approval ID and returns status (valid, expired, revoked) with on-chain proofs.
  - `batch-verify`: Verifies multiple approvals for bulk checks (e.g., by insurers).
- **Real-World Impact**: Streamlines insurance claims and clinic admissions, addressing trust issues in international telemedicine.
- **Security**: Read-only; integrates with ApprovalIssuer to ensure data consistency via traits.

### 4. MAPToken.clar
- **Purpose**: Implements a fungible token (FT) for incentives and fees, following the SIP-010 standard for Stacks tokens.
- **Key Functions**:
  - `transfer`: Standard token transfer with fees for approvals.
  - `mint-reward`: Mints tokens to doctors for issuing approvals or patients for feedback.
  - `burn-fee`: Burns a small fee on transactions to fund governance.
- **Real-World Impact**: Incentivizes participation, solving low adoption in decentralized health systems by rewarding quality contributions.
- **Security**: Post-conditions limit minting to governance or specific events; anti-inflation measures via supply caps.

### 5. Governance.clar
- **Purpose**: Decentralized governance for protocol upgrades, such as adding new approval types or verifying standards.
- **Key Functions**:
  - `propose-upgrade`: Allows token holders to propose changes.
  - `vote-on-proposal`: Weighted voting based on MAP token holdings.
  - `execute-proposal`: Executes passed proposals, like updating contract parameters.
- **Real-World Impact**: Ensures the system evolves with global regulations, solving rigidity in traditional health tech.
- **Security**: Time-locked proposals; quorum requirements; integrates with MAPToken for voting weights.

### 6. AuditLog.clar
- **Purpose**: Maintains an immutable log of all critical actions for auditing and compliance.
- **Key Functions**:
  - `log-event`: Appends events like approval issuance or revocation (called by other contracts).
  - `query-logs`: Filters and retrieves logs by user, time, or event type.
- **Real-World Impact**: Facilitates regulatory audits, addressing accountability gaps in virtual health services.
- **Security**: Append-only; no deletions; post-conditions ensure logs are tied to caller principals.

## Deployment and Usage

### Prerequisites
- Stacks Wallet (e.g., Hiro Wallet) for interacting with contracts.
- Clarity development tools: Install via `cargo install clarity-repl` or use Stacks CLI.

### Deployment Steps
1. Clone this repo: <this-repo>
2. Navigate to `/contracts` and deploy each .clar file using Stacks CLI: `stacks deploy <contract-name>.clar`
3. Set up traits and dependencies (e.g., ApprovalIssuer depends on UserRegistry).
4. Initialize governance with initial token distribution.

### Interacting with the dApp
- Build a frontend using Stacks.js to call contract functions.
- Example: Register as a doctor, issue an approval, then verify it via a public endpoint.

## Tokenomics
- **Total Supply**: 1,000,000 MAP tokens.
- **Distribution**: 40% community rewards, 30% treasury, 20% developers, 10% liquidity.
- **Utility**: Fees for premium features; staking for governance votes.


## Risks and Disclaimers
- This is not medical advice; consult professionals.
- Blockchain transactions are irreversible; use testnet first.
- Compliance: Ensure usage aligns with local laws (e.g., data privacy).

## Contributing
Fork the repo, submit PRs for improvements. Focus on Clarity best practices.

## License
MIT License. See LICENSE file for details.