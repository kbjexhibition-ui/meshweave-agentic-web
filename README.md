# MeshWeave — Open Agentic Web Studio (MVP 0.3 Conforming)

Portable browser-native multi-agent network conforming to the **Worldwide Agentic Web Minimum Viable Specification (MVP 0.3)** for the **Cognizant Open Agentic Web Challenge**.

## Public Open Agentic Web Artifacts
- `public/agent-manifest.json` — Machine-readable manifest (`front_man`, resolved Neuro SAN JSON paths, `peer_policy`, router metadata)
- `public/networks/meshweave_analyst.network.json` — Portable data-only Neuro SAN agent graph with JSON Schema & `sly_data` allow-lists
- `public/networks/peer_citation_verifier.network.json` — Peer-callable verification network executed inside the caller browser sandbox
- `public/links.json` — Symbolic peer-network binding map
- `public/runtime/agentic-runtime.js` — Standard browser JavaScript runtime with schema validation, deny-by-default `sly_data` filtering, peer consent gate, and pluggable inference (Default Local / Chrome Gemini Nano / BYOK OpenAI-compatible)
- `public/.well-known/agent-card.json` — Optional A2A discovery metadata

## Quick Start
```bash
npm install
npm run dev
```
