# Owner-operated protected publication

GitHub required-reviewer environments support owner approval when Prevent self-review is disabled. An additional person is not a GitHub requirement in this configuration. The earlier requirement for a separate reviewer and mandatory self-review prevention was introduced in project documentation and is withdrawn. Previous automatic review rejected direct production connector writes outside a protected workflow. It did not establish a requirement for a second human reviewer.

Use the configured marketplace-edge-production and quartermaster-db-production environments with the owner as required reviewer, administrator bypass disabled, and engineering/phoenix66-preview as the deployment branch. Keep credentials in those environments. A deployment job waits for the owner to approve it before accessing the protected credential.

## Review package

- Accepted source 1225f0a881c3793a4d21ad0c5728572780dca701.
- Browser and transaction acceptance 48320461312.
- Artifact 16293273220, digest sha256:eff77690f48d6a7344968f748cb193e00bdb82dbbe102747981e549302633bed.
- Database gate 48320876534.
- Staged Edge workflow in protected-edge-workflow.yml.
- Staged database workflow in protected-quartermaster-workflow.yml.
- Exact production v20 recovery files in ../marketplace116c/recovery/edge-v20 on this branch.
- Current Pages recovery 9ed4a23d-5e37-4794-ae38-4adaa0d48f82.

The workflow files remain review drafts. Review their exact pinned CLI, target, artifact verification, prior-version checks and SQL before promotion. Validate the CLI version resolves before enabling the Edge workflow. The database draft performs only the tested function replacement and records its migration in the same transaction.

## Publication sequence

1. Owner reviews this package and the two workflow drafts.
2. The engineering agent promotes the reviewed files into .github/workflows on engineering/phoenix66-preview and prepares exact release manifests. This is a repository change requiring normal approval review.
3. Owner approves the waiting quartermaster-db-production deployment in GitHub Actions through Review deployments, selects the environment and chooses Approve and deploy.
4. Owner starts the pinned Marketplace Edge workflow if needed, then approves its marketplace-edge-production job through Review deployments.
5. The engineering agent verifies the installed function versions, JWT and automation settings, then publishes the matching sealed Pages artifact through the existing Pages production gate. Owner approves any waiting existing environment gate.
6. After successful verification, delete QUARTERMASTER_PRODUCTION_DATABASE_URL from quartermaster-db-production. An authorised account or connector with environment-secret deletion permission must perform and verify this.

No production deployment is executed by preparing this review package. If automatic review rejects workflow promotion or publication, preserve its exact reason and obtain review of that concrete protected operation. Do not retry direct connector deployment.
