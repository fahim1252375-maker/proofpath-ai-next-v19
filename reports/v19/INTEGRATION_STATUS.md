# V19 Integration Status

| Integration | Status | Evidence / next action |
|---|---|---|
| OpenAI inference | BLOCKED | Adapter and unavailable state exist; no authorized key/zero-cost allowance in this workspace. |
| OpenAI embeddings | BLOCKED | Bounded adapter exists; live vectors and semantic persistence require owner credentials and staging DB. |
| Resend email | BLOCKED | Adapter boundary exists; verified sender and API key are unavailable. |
| Local OCR | PARTIAL | Existing bounded local OCR adapter and synthetic tests remain; deployed runtime verification is not run. |
| pgvector | BLOCKED | No Neon project/token or live extension migration was used. |
| MCP | PASS (local) | Existing read-only stdio implementation and prior Inspector evidence are retained; no external deployment. |
| Render | BLOCKED | Credential-free blueprint and compiled start path are ready; no connected account in this workspace. |
| Neon | BLOCKED | No remote resource or credential is available here. |

No live provider call, paid call, real email, public deployment or external resource was created.
