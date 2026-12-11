# V22 Source Reconciliation

- Local repository and GitHub origin are `fahim1252375-maker/proofpath-ai-next-v19`.
- The Render-connected base branch is `codex/v9-completion-20261208`, at V21 merge commit `e85334425c85cbc37fde4fb2a616682869bdba02` before V22 work.
- V21 PR #1 is merged. V22 work is isolated on `codex/v22-master-20261211`, parented by the V21 merge commit.
- V22 is recorded in [Draft PR #2](https://github.com/fahim1252375-maker/proofpath-ai-next-v19/pull/2). The public-catalogue filter follow-up is source commit `b8f75c3d92bedd0259a3a8be0fc5497e2a29486c`; check outcomes are available on the PR.
- The V21 source branch is `codex/v21-full-product-20261210`; its PR merge is represented on the base by the merge commit above.
- The V21 completion/reconciliation documents contain an older Render snapshot (`526b591...`). The later post-merge Render read-only inspection confirmed live commit `e853344...`, matching GitHub base. The latter is the current deployment source of truth for this V22 report.
- V22 has not been deployed. Render auto-deploy is disabled, so pushing the feature branch does not change the live service.
- Existing untracked V21 browser evidence, research `.DS_Store` entries and V21 upload ZIPs were left untouched. They were not staged into the V22 implementation commit.

The V22 branch adds no migration SQL, environment variables, package dependencies, or catalogue records. It now supports funding-text filters and conservative, cycle-aware applicant-country filters using reviewed eligibility evidence. The public catalogue remains empty. See the [research report](FINAL_RESEARCH_REPORT.md) for the missing original archive and unresolved review queue.
