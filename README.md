# Digital Passport for AI Agents

Digital Passport is a hackathon MVP that gives AI agents a verifiable identity anchor on Algorand.

This repository focuses on one complete end-to-end flow:

1. Connect wallet
2. Issue an agent passport (canonical payload + hash)
3. Anchor proof on Algorand TestNet
4. Verify the anchored passport integrity and ownership

## Why this exists

Autonomous agents need identity, provenance, and accountability. This project demonstrates a practical trust layer that developers can plug into agentic systems.

## Scope

- Single-feature MVP for AlgoBharat submission
- Full-stack, one-user flow
- Blockchain-backed proof path from click to transaction confirmation

## Project planning

- Product Requirements Document: `PRD.md`

## Setup

1. Install dependencies:

```bash
npm install
```

2. Start the app locally:

```bash
npm run dev
```

3. Open the Vite URL shown in terminal (usually `http://localhost:5173`).

## Quality checks

- Lint:

```bash
npm run lint
```

- Tests:

```bash
npm run test
```

- Typecheck + production build:

```bash
npm run build
```

## 3-5 minute demo flow for judges

1. Click `Connect Wallet` and confirm Pera connection on Algorand TestNet.
2. Fill passport fields and click `Issue Passport`.
3. Show `Passport issued on-chain`, then copy `Transaction ID` and `Payload hash` using the copy buttons.
4. Paste `Transaction ID` and owner address in verification section, then click `Verify Passport`.
5. Show deterministic output (`VALID/INVALID`, reason code, and machine-readable JSON).
6. If network/wallet call fails, show retry actions (`Retry Connect`, `Retry Issuance`, `Retry Verification`) and continue demo.

## Architecture summary

- `src/passport/canonical.ts`: deterministic payload canonicalization and SHA-256 hash generation.
- `src/passport/issuer.ts`: issuance flow, note anchor construction, signing, send, and confirmation.
- `src/passport/verifier.ts`: confirmation/sender/hash checks with deterministic reason codes.
- `src/App.tsx`: user flow orchestration, UX states, retries, and copyable evidence.
