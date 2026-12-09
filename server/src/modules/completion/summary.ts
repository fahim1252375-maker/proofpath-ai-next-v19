/**
 * Tracked, non-sensitive completion summary used by the offline preview and
 * the read-only admin completion endpoint.
 *
 * This is intentionally a snapshot of repository evidence, not live database
 * state. Catalogue publication and reviewer decisions remain separate gates.
 */
export const offlineSummary = {
  schema: 'proofpath.slice6.15.summary.v1',
  generated_at_utc: '2026-12-07T11:15:37.101Z',
  verdict: 'REVIEW READY',
  mode: 'MODE_A_SAFE_PREFLIGHT_ONLY',
  baseline: {
    universities: 30,
    scholarships: 16,
    programmes: 25,
    pilot_references: 12,
    canonical_identities: 8,
    claims: 35,
    source_artifacts: 35,
    historical_duplicates: 4,
    source_register_rows: 206,
    unresolved_queue: 52,
  },
  migration: {
    files: 34,
    latest: '0034_catalogue_lifecycle_and_readiness_idempotency.sql',
    static_review: 'PASS_WITH_LIMITATIONS',
    applied: false,
    shared_database_written: false,
  },
  validation: {
    typecheck_client: 'PASS',
    typecheck_server: 'PASS',
    build: 'PASS',
    focused_tests: { status: 'PASS', files: 12, tests: 55 },
    full_server_suite: 'NOT_RUN',
    docker_inventory: 'BLOCKED_DOCKER_SOCKET_PERMISSION',
    postgresql_rehearsal: 'NOT_RUN',
    readiness_concurrency: 'NOT_RUN',
    browser: 'BLOCKED',
    accessibility: 'NOT_RUN',
    performance: 'NOT_RUN',
    git_diff_check: 'PASS',
  },
  authorization_gaps: [
    'Disposable PostgreSQL/Docker creation and migration execution',
    'Synthetic database writes and concurrency stress',
    'Catalogue transition persistence/import/publication',
    'Browser host permission or supported runtime',
    'Live providers, deployment and external security review',
  ],
  safety: {
    database_written: false,
    migration_applied: false,
    docker_created: false,
    import_performed: false,
    publication_performed: false,
    external_provider_called: false,
    deployment_performed: false,
  },
} as const;
