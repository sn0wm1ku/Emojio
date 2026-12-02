# Risk register

The single risk register for this project. Re-evaluate when a dependency is added, when
authentication or data scope changes, or after an incident.

## Information assets

| Asset                         | Sensitivity | Notes                                         |
| ----------------------------- | ----------- | --------------------------------------------- |
| Source code and level data    | Low         | No secrets, no personal data, no client data. |
| `pnpm-lock.yaml`              | Low         | Pins every direct and transitive dependency.  |
| Built page (`outputs/emojio`) | Low         | Regenerated from source; not tracked in git.  |

The project stores and processes no personal data, credentials or payment data.

## Risks

Residual risk must be accepted by a named person. Entries marked "pending" have not been
accepted yet.

| ID  | Risk                                                                                                                                                                                | Likelihood | Impact | Countermeasures                                                                                                                                                           | Residual | Owner | Accepted by | Re-evaluate               |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- | ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- | ----- | ----------- | ------------------------- |
| R1  | A compromised or vulnerable npm dependency runs on the developer's machine or ships in the built page.                                                                              | Low        | Medium | Lockfile kept; frozen install and `pnpm audit --audit-level high` in `scripts/ci.sh`; few runtime dependencies.                                                           | Low      | Alex  | pending     | 2027-03-01                |
| R2  | A secret is committed, because no pre-commit secrets scan (gitleaks or TruffleHog) is installed.                                                                                    | Low        | Medium | The project uses no secrets today. Install a scanner before the repository gets a remote.                                                                                 | Low      | Alex  | pending     | On first remote           |
| R3  | Changes merge without the checks running, because there is no CI, branch protection or update bot.                                                                                  | Medium     | Low    | `sh scripts/ci.sh` is run by hand. Add CI, branch protection and Dependabot or Renovate with the remote.                                                                  | Low      | Alex  | pending     | On first remote           |
| R4  | The `deepmerge-ts` override breaks `eslint-plugin-functional` on a future update, silently weakening lint.                                                                          | Low        | Low    | Lint is part of `pnpm run check` and fails loudly; remove the override when the plugin is patched.                                                                        | Low      | Alex  | pending     | 2027-03-01                |
| R5  | The game is unusable for screen-reader users (README, deviation 4).                                                                                                                 | High       | Low    | State changes are announced as text; documented as a known gap.                                                                                                           | Medium   | Alex  | pending     | Before any public release |
| R7  | A host may not run the wait as a task, may hold the model's reply until the wait ends, or may not let the view call the server; the game then ends with no reaction from the model. | Medium     | Low    | The view falls back to drafting a chat line; every path is covered by tests against real clients.                                                                         | Low      | Alex  | pending     | On first host test        |
| R8  | The HTTP server on Cloudflare has no sign-in and no rate limit: anyone with the URL can call it, and heavy use could exhaust the account's Workers and Durable Objects allowance.   | Medium     | Low    | It stores nothing and holds no personal data; games are separated by random ids; inputs are schema-validated. Add a rate-limit rule or Cloudflare Access if it is abused. | Low      | Alex  | pending     | After first public demo   |
| R9  | The Worker is built with Cloudflare's `cf` CLI, a release candidate (1.0.0-rc.7); its config format or commands may change.                                                         | Medium     | Low    | Versions are pinned in the lockfile; `pnpm run check` builds the Worker.                                                                                                  | Low      | Alex  | pending     | On `cf` 1.0               |
| R6  | The game page has not been exercised inside a real MCP Apps host, so host-specific sizing or focus problems are unknown.                                                            | Medium     | Low    | Server verified over stdio with the official client; page verified in Chrome.                                                                                             | Low      | Alex  | pending     | On first host test        |
