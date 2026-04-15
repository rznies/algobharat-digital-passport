# Digital Passport

Digital Passport provides verifiable identity proof for agents and automations on Algorand TestNet.

It lets you:
- connect a wallet as the owner identity,
- create a canonical passport payload,
- anchor the payload hash on-chain,
- verify integrity and ownership from transaction evidence.

## What it solves

When an agent performs actions, other systems need to answer:
- Who owns this agent?
- Was this identity payload tampered with?
- Can the proof be independently verified on-chain?

This app provides a deterministic proof flow for those checks.

## Core use cases

- Agent onboarding with wallet-bound identity proof
- Provenance checks before allowing sensitive actions
- Compliance/audit trails with on-chain verification evidence
- Portable machine-readable verification output for backend policy engines

## How it works

1. User fills passport fields.
2. App canonicalizes payload and computes SHA-256 hash.
3. User signs a zero-value Algorand transaction containing anchor metadata in the note.
4. App confirms transaction, then returns `txId` and `payloadHash`.
5. Verifier recomputes hash from payload, fetches tx, and validates:
   - transaction exists and is confirmed,
   - sender matches expected owner address,
   - anchored hash matches recomputed hash.
6. Result is returned as deterministic `VALID` or `INVALID` with reason code.

## Run locally

```bash
npm install
npm run dev
```

Open the local URL shown by Vite (usually `http://localhost:5173`).

## Run in production

Live app: `https://algobharat.vercel.app`

## How to use

1. Click `Connect Wallet` and approve in Pera Wallet.
2. Complete all passport fields.
3. Click `Issue Passport`.
4. Copy `Transaction ID` and `Payload hash` from the success state.
5. In verification section, provide:
   - `Transaction ID`
   - `Expected owner address`
   - same passport payload fields
6. Click `Verify Passport` and review status, reason code, and JSON result.

## Verification outcomes

- `VALID` + `OK`: proof is consistent and owner-bound.
- `INVALID` with explicit reason code, including:
  - `TX_NOT_FOUND`
  - `TX_NOT_CONFIRMED`
  - `TX_POOL_ERROR`
  - `OWNER_MISMATCH`
  - `INVALID_ANCHOR_NOTE`
  - `HASH_MISMATCH`

## Quality checks

```bash
npm run lint
npm run test
npm run build
```

## Project structure

- `src/passport/canonical.ts`: canonicalization, validation, hashing
- `src/passport/issuer.ts`: transaction assembly/sign/send/confirm
- `src/passport/verifier.ts`: deterministic verification engine
- `src/App.tsx`: end-to-end UX flow, retry states, copyable evidence
- `src/algorand/client.ts`: Algorand network client adapter
- `src/wallet/peraClient.ts`: Pera wallet adapter
