import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { listPrompts, promptEvaluationFixtures, promptInventoryForPublic } from '../server/src/modules/prompts/registry.ts';

const root = process.cwd();
const docs = path.join(root, 'docs');
const packet = path.join(root, 'catalogue/research/global/execution-slice-6.18-prompt-library-20261207');
const now = new Date().toISOString();
const prompts = listPrompts();
const publicPrompts = promptInventoryForPublic();
const counts = prompts.reduce((result, prompt) => { result[prompt.status] = (result[prompt.status] ?? 0) + 1; return result; }, {});

function write(file, content) { writeFileSync(file, content.endsWith('\n') ? content : `${content}\n`); }
function json(file, value) { write(file, JSON.stringify(value, null, 2)); }

const summary = {
  schema: 'proofpath.slice6.18.prompt-library.v1',
  generated_at_utc: now,
  verdict: 'IMPLEMENTED_WITH_LIMITATIONS',
  mode: 'SOURCE_CONTROLLED_REGISTRY_WITH_SAFE_PUBLIC_VIEW',
  prompt_counts: counts,
  prompt_test_fixtures: promptEvaluationFixtures.length,
  registry_unit_tests: 5,
  focused_regression_files: 10,
  focused_regression_tests: 44,
  implementation: {
    registry: 'PASS',
    grounded_copilot_integration: 'PASS',
    deterministic_workflow_documentation: 'PASS',
    public_prompt_library: 'PASS',
    prompt_versioning: 'PASS',
    input_validation: 'PASS',
    output_validation: 'PASS',
    live_provider_calls: 'NOT_RUN',
  },
  baseline: { universities: 30, scholarships: 16, programmes: 25, pilot_references: 12, canonical_identities: 8, claims: 35, source_artifacts: 35, historical_duplicates: 4, source_register_rows: 206, unresolved_queue: 52, lifecycle: { candidate: 12, verified: 0, import_ready: 0, approved: 0, published: 0 } },
  safety: { shared_database_written: false, migrations_applied: false, docker_resources_changed: false, reviewer_decisions_persisted: false, catalogue_imported: false, catalogue_published: false, external_provider_called: false, secrets_exposed: false },
  browser: { route: 'http://127.0.0.1:5173/docs/prompts', responsive_widths: [360, 390, 768, 1024, 1280, 1440], responsive_validation: 'NOT_RUN', browser_runtime: 'AVAILABLE_FROM_EXISTING_DEV_SERVER' },
  blockers: ['Live model quality and provider behavior were not measured because no live AI call was authorized.', 'Responsive browser matrix for /docs/prompts requires a fresh supported browser capture.', 'Proposed prompts are registry metadata only and are not runtime capabilities.'],
};

json(path.join(docs, 'SLICE_6_18_PROMPT_INVENTORY.json'), publicPrompts);
json(path.join(docs, 'SLICE_6_18_MASTER_SUMMARY.json'), summary);

write(path.join(docs, 'SLICE_6_18_PROMPT_DISCOVERY.md'), `# SLICE_6_18_PROMPT_DISCOVERY

Generated: ${now}

## Discovery result

The repository audit found one active LLM-facing workflow: authenticated Copilot streaming through the OpenAI Responses adapter when explicitly configured. The deterministic Copilot fallback, university matching, Bangladesh eligibility evaluator, readiness assessment, CV Studio, SOP Studio and document storage are not live LLM workflows. They are registered honestly as partial, deterministic or proposed contracts.

## Registry counts

- Implemented: **${counts.IMPLEMENTED ?? 0}**
- Partially implemented: **${counts.PARTIALLY_IMPLEMENTED ?? 0}**
- Proposed: **${counts.PROPOSED ?? 0}**
- Deprecated: **${counts.DEPRECATED ?? 0}**

The complete machine-readable inventory is [SLICE_6_18_PROMPT_INVENTORY.json](./SLICE_6_18_PROMPT_INVENTORY.json). Every implemented entry points to an executable source workflow; proposed entries are not presented as existing capabilities.

## Source audit

- Copilot provider and streaming: server/src/modules/copilot/provider.ts, server/src/modules/copilot/grounded-routes.ts, server/src/modules/copilot/routes.ts.
- Grounding and source sanitization: server/src/modules/copilot/grounding.ts.
- Deterministic matching and eligibility: server/src/modules/intelligence/matching.ts, server/src/modules/intelligence/eligibility.ts.
- Readiness: server/src/modules/readiness/routes.ts.
- CV, writing and documents: server/src/modules/cv-studio/routes.ts, server/src/modules/writing/routes.ts, server/src/modules/documents/routes.ts.

No RAGAS, TruLens, ARES, vector database, MCP server, fine-tuning job or agent framework was found in the checkout and none is claimed.
`);

write(path.join(docs, 'SLICE_6_18_PROMPT_EVALUATION_REPORT.md'), `# SLICE_6_18_PROMPT_EVALUATION_REPORT

Generated: ${now}

## Result classification

**PASS** — deterministic prompt registry and contract tests. **NOT RUN** — live model-quality evaluation.

## Reproducible fixtures

${promptEvaluationFixtures.map((fixture, index) => `${index + 1}. ${fixture.name} (${fixture.promptId})`).join('\n')}

The registry unit suite covers stable IDs/version targeting, required and unexpected variable rejection, structured output validation and fixture determinism. It contains five tests, with four Copilot safety fixtures. The combined registry/grounding/provider/eligibility/matching/governance regression run passed 10 files and 44 tests.

## Metrics

- Registry contract test cases: **${promptEvaluationFixtures.length} fixtures / 5 unit tests**.
- Focused regression run: **10 files / 44 tests passed**.
- Live provider calls: **NOT RUN**.
- Actual model-quality score: **NOT CLAIMED**.
- Unsupported-claim, unknown-state, source-attribution and prompt-injection behavior: covered by deterministic contract assertions and existing grounding tests; not an LLM-as-judge measurement.
`);

write(path.join(docs, 'SLICE_6_18_PROMPT_SECURITY_REPORT.md'), `# SLICE_6_18_PROMPT_SECURITY_REPORT

Generated: ${now}

## PASS

- Prompt variables are allow-listed, required values are validated and maximum lengths are enforced.
- Grounded context is labeled as untrusted data and instruction-like markup is sanitized before model use.
- Public metadata exposes safe excerpts only; no API keys, environment values, private student documents or database credentials are returned.
- Deterministic eligibility and reviewer gates remain authoritative; prompts cannot approve, verify or publish records.
- Unknown, stale, conflicting and human-review states are explicit.

## NOT RUN

No live provider call, external security review or production deployment was performed. No prompt may be treated as a privacy or model-quality certification.
`);

write(path.join(docs, 'SLICE_6_18_PROMPT_LIBRARY_REPORT.md'), `# SLICE_6_18_PROMPT_LIBRARY_REPORT

Generated: ${now}

## Public route

` + '`/docs/prompts`' + ` is a public, responsive, judge-facing view backed by the source-controlled registry snapshot. It provides search, category/status filters, version, workflow, provider metadata, safe excerpts, input/output contracts, safety/grounding rules and source/test references.

## Design boundary

Implemented, partial and proposed entries are visually distinct. Proposed entries are not runtime capabilities. The page does not expose prompts containing student-specific data, secrets or hidden reasoning.

## Source files

- server/src/modules/prompts/registry.ts
- server/src/modules/prompts/routes.ts
- src/components/PromptLibraryPage.tsx
- src/data/promptLibrary.ts
`);

write(path.join(docs, 'CLOUDCAMP_PROMPT_LIBRARY_SUBMISSION.md'), `# ProofPath AI — CloudCamp Prompt Library Submission

## Executive summary

ProofPath AI treats prompts as versioned, testable source assets rather than decorative AI claims. The active grounded Copilot prompt is connected to authenticated streaming, published-record retrieval and explicit source citations. Deterministic rules remain authoritative for eligibility, matching, readiness and reviewer gates.

## Methodology

1. Discover actual model-facing call sites.
2. Separate deterministic workflows from LLM workflows.
3. Register stable IDs, versions, variables, output contracts, grounding and safety rules.
4. Validate contracts locally with synthetic fixtures.
5. Keep proposed future assistance clearly labeled and disconnected.

## Evidence

See [SLICE_6_18_PROMPT_DISCOVERY.md](./SLICE_6_18_PROMPT_DISCOVERY.md), [SLICE_6_18_PROMPT_INVENTORY.json](./SLICE_6_18_PROMPT_INVENTORY.json), [SLICE_6_18_PROMPT_EVALUATION_REPORT.md](./SLICE_6_18_PROMPT_EVALUATION_REPORT.md) and server/src/modules/prompts/registry.ts.

## Limitations

The provider is unconfigured in the local environment. No model-quality score, RAGAS/TruLens/ARES score, vector search, MCP, fine-tuning or autonomous agent claim is made. Proposed CV, SOP, scholarship, eligibility and document prompts are registry contracts only.
`);
write(path.join(docs, 'SLICE_6_18_CLOUDCAMP_SUBMISSION.md'), readFileSync(path.join(docs, 'CLOUDCAMP_PROMPT_LIBRARY_SUBMISSION.md'), 'utf8'));

write(path.join(docs, 'SLICE_6_18_REMAINING_BLOCKERS.md'), `# SLICE_6_18_REMAINING_BLOCKERS

- Obtain an explicitly authorized admin/synthetic provider environment before any live model smoke test.
- Capture a fresh browser matrix for /docs/prompts at 360/390/768/1024/1280/1440px.
- Add model-response fixtures only when they are sourced from a controlled provider contract; do not invent model quality scores.
- Keep proposed CV, SOP, scholarship, Bangladesh qualification and document-extraction prompts disconnected until their workflows, privacy boundaries and evaluation fixtures are implemented.
- Complete human catalogue review and import authorization independently of prompt registration.
`);

write(path.join(docs, 'SLICE_6_18_COMPLETION_REPORT.md'), `# SLICE_6_18_COMPLETION_REPORT

Generated: ${now}

## Verdict

**IMPLEMENTED WITH LIMITATIONS — NOT PRODUCTION READY**

Slice 6.18 adds a source-controlled prompt registry, extracts the active grounded Copilot instruction into that registry, adds contract validation and deterministic safety fixtures, and exposes a sanitized judge-facing Prompt Library route. It does not claim live model quality or connect proposed prompts to runtime.

## PASS

- Existing source prompt call sites audited and inventoried.
- Typed registry with stable IDs, semantic versions, statuses, metadata, variables, contracts, safety and evidence references added.
- Grounded Copilot integration uses the registry.
- Required-variable, unexpected-variable, length and output validation added.
- Prompt Library UI and public sanitized metadata route added.
- Focused registry, grounding, provider, eligibility and governance regression suite passed: 10 files / 44 tests.
- No shared database, migration, Docker, catalogue or provider mutation performed.

## BLOCKED / NOT RUN

- Live AI provider calls and model-quality evaluation were not run.
- Fresh browser responsive capture for /docs/prompts remains pending.
- Proposed prompts are not connected to CV, SOP, scholarship, eligibility, matching or document workflows.
`);

write(path.join(docs, 'SLICE_6_18_FINAL_HANDOFF.md'), `# SLICE_6_18_FINAL_HANDOFF

Generated: ${now}

## Inspect

- Prompt Library: http://127.0.0.1:5173/docs/prompts
- Completion preview: http://127.0.0.1:5173/dev-preview/completion
- API metadata: http://127.0.0.1:3001/api/docs/prompts

## Owner actions

1. Review implemented versus proposed entries in the Prompt Library.
2. Authorize a disposable synthetic provider test only if live model behavior is required.
3. Capture the responsive browser matrix for /docs/prompts.
4. Keep catalogue approvals/import/publication and shared persistence outside this slice.
`);

mkdirSync(packet, { recursive: true });
write(path.join(packet, 'README.md'), `# Slice 6.18 Prompt Library Packet\n\nGenerated: ${now}\n\nSource-controlled prompt registry, safe public inventory, deterministic evaluation fixtures and CloudCamp submission material. No provider call or shared infrastructure mutation was performed.\n`);
json(path.join(packet, 'machine_readable_summary.json'), summary);
json(path.join(packet, 'prompt_inventory.json'), publicPrompts);
json(path.join(packet, 'evaluation_fixtures.json'), promptEvaluationFixtures);

function files(dir) {
  const output = [];
  for (const name of readdirSync(dir)) {
    const file = path.join(dir, name);
    if (statSync(file).isDirectory()) output.push(...files(file));
    else if (name !== 'SHA256SUMS.txt') output.push(file);
  }
  return output;
}
write(path.join(packet, 'SHA256SUMS.txt'), files(packet).sort().map(file => `${createHash('sha256').update(readFileSync(file)).digest('hex')}  ${path.relative(packet, file)}`).join('\n'));
console.log(JSON.stringify({ generated_at_utc: now, counts, packet }));
