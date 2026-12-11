# ProofPath AI V22 — Remaining Limitations

## Research and catalogue

- The catalogue is empty. The retained 71 candidates are 30 universities, 25 programmes and 16 awards; 52 research items remain unresolved and none is approved or published.
- The 120 university / 150 bachelor's programme / 120 scholarship target is not met. The original 44-file source ZIP is missing, and current official-source collection plus named human review is still required.
- Four duplicate relationships require explicit human decisions; the NUS conflict remains quarantined.
- RAG quality scoring is blocked until source and labeled query datasets are supplied.

## Product and external integrations

- Live AI and OCR providers were not called. Document analysis remains manual where the provider is absent.
- Email, push and calendar delivery were not verified with live messages. Production sender-domain verification remains an owner task.
- The browser pass used a synthetic local student; owner-account persistence and real administrator workflows still need authorized QA.
- The build retains the 742 KB raw Three.js advisory. The globe chunk is now deferred and was observed loading on demand.

## Deployment and data operations

- V22 has not been deployed. Render staging remains on V21 commit `e85334425c85cbc37fde4fb2a616682869bdba02`; auto-deploy is disabled.
- Shared Neon was not queried or modified. No catalogue import, approval or publication occurred.
- After PR review and merge, an authorized operator must manually deploy the merged commit and verify staging. Follow [V22 deployment instructions](V22_DEPLOYMENT_GUIDE.md).
