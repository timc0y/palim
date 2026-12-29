# Contributing

Palim is small on purpose: one publisher, one path that forwards files unchanged, one email
provider. The best changes make it clearer or remove something.

## Before you open a pull request

```sh
npm ci
npm run format:check
npm run check                                 # types, syntax and tests
npm run build                                 # assets and Worker bundle
python3 scripts/runtime-proof.py --browser    # the whole product in Chromium
```

The browser run needs `pip install playwright==1.56.0` and `playwright install chromium`.

## What a change needs

- **Forwarding** keeps its byte-for-byte test.
- **Sending** covers repeated and simultaneous requests, and an uncertain answer from the provider.
- **Book output** passes EPUBCheck.
- **Design** follows [docs/design.md](docs/design.md). Look at each control at rest, on hover and
  on focus, in light and dark.
- **Dependencies** earn their place by removing work Palim would otherwise own.

Use invented books and addresses in tests and screenshots. Never commit a real manuscript, Kindle
address, token or provider response.
