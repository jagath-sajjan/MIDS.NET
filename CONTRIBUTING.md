# contributing to mids

Thank you for helping improve MIDS. Keep changes focused and explain the user
impact and any security or privacy tradeoffs. Open an issue before a substantial
change so its scope can be discussed.

## project constraints

- Keep MIDS one to one, code only, and end to end encrypted.
- Never add a secret to a URL query, request URL, log, or persistent browser storage.
- Do not add a runtime dependency without a written reason.
- Do not add files, links, rich markup, discovery, accounts, or message persistence.
- Keep interface text factual. Do not describe MIDS as certified for government or
  military use.
- Keep code under GPL-3.0-only. Documentation is under CC BY-SA 4.0; see
  [docs/LICENSE.md](docs/LICENSE.md).

## local checks

Use Node 22.12 or newer and run these checks before submitting:

```sh
npm run typecheck
npm run lint
npm test
npm run format
npm run test:e2e
```

Add or update tests for behavior changes. E2E mode uses BroadcastChannel between
pages in one browser context and does not test the production Supabase network.

## submitting changes

Submit a focused pull request with a concise description, tests run, and any
known limitations. Do not include credentials, room links, secrets, or real
message content in issues, screenshots, logs, or test fixtures.

Sign off each commit using the Developer Certificate of Origin:

```sh
git commit -s
```

The `Signed-off-by` trailer certifies the contribution under the terms described
in [DCO.md](DCO.md). Contributions without a valid sign-off may be declined.
