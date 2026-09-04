# Distribution and release design

## Understanding summary

- The starter should produce MCP servers that can be distributed through npm, GHCR,
  and the official MCP Registry.
- Packaging failures must be detected before publication.
- Releases should be version-driven from `main` and create Git tags automatically.
- A partial publication must be safe to rerun without inventing another version.
- Projects created from the starter must replace all package, repository, image, and
  MCP identities before publishing.
- The starter itself must remain protected from accidental npm or Registry publication.
- Domain fixtures, credentials, tools, and provider behavior do not belong in the
  reusable distribution layer.

## Assumptions

- Derived repositories use GitHub Actions, GHCR, npm, and the official MCP Registry.
- Node.js 24 and pnpm remain the supported runtime and package manager.
- npm Trusted Publishing is preferred, with an `NPM_TOKEN` secret available as a
  compatibility fallback.
- Releases use immutable semantic versions and a matching `vX.Y.Z` Git tag.
- One versioned OCI package and one npm package are described by `server.json`.

## Decision log

1. Keep `private: true` in the starter. A derived project must remove it deliberately.
2. Keep package verification active in every project, including while the package is
   private.
3. Gate release automation with the `MCP_RELEASE_ENABLED` repository variable.
4. Keep `server.example.json` in the starter and require a customized `server.json`
   before releases can be enabled.
5. Derive the runtime version from `package.json`; validate the remaining static
   release metadata before creating a tag.
6. Let the regular container workflow own `latest`, branch, pull-request, and SHA tags.
   Let the release workflow exclusively own immutable version tags.
7. Create the Git tag only after tests, package smoke testing, and Registry manifest
   validation have passed.
8. Check every external artifact independently so a failed release can resume safely.

## Final design

The always-on layer contains an npm executable contract, a package smoke test that
packs and installs the artifact in a temporary directory, runtime version alignment,
and CI coverage. It does not publish anything.

The opt-in layer contains the example Registry manifest and the release workflow. When
`MCP_RELEASE_ENABLED` is `true`, a push to `main` validates project identity and version
alignment, runs all quality gates, creates the matching Git tag, and publishes the
versioned OCI image, npm package, Registry entry, and GitHub release. Existing matching
artifacts are skipped on a rerun. Unexpected registry responses or mismatched artifacts
fail the release instead of being treated as success.
