# AI and RAG Evaluation Report

- Local Ollama invocation using installed `qwen3.5:4b` completed a grounded local inference smoke (45 generated tokens). This verifies that local model invocation works on this machine only; it does not enable hosted AI.
- Local readiness showed the AI and email providers unconfigured and `liveInvocation: false`. No API secret was read or printed; no paid API call was made.
- `npm run rag:evaluate` returned **`BLOCKED_MISSING_RETRIEVAL_DATASET_OR_LABELS`**. The original Slice 6.2 catalogue CSV, Slice 6.20 golden and held-out query sets, and Slice 6.23 calibration set were not found in the checked project evidence. Do not substitute synthetic examples for these evaluation datasets.
- The 71-candidate research packet remains governed by review and is not an approval dataset. No candidate was reviewed, imported or published in this continuation.
- Synthetic evaluator fixtures may test evaluator mechanics, but do not establish retrieval precision, recall, grounding or factual accuracy. RAG quality is therefore **NOT VERIFIED**.
- Owner action: restore the original assets from the authoritative archive, verify their manifest/checksums, preserve held-out separation, then rerun evaluation with human-validated labels.
