# Dependency ownership

The production versions are fixed in package.json and the committed lockfile. These direct dependency licences were inspected from the installed package metadata on 25 October 2026.

- `@cf-wasm/resvg`: bounded SVG-to-PNG rendering with its resvg WASM dependency. MPL-2.0; see `THIRD_PARTY.md`.
- `@cloudflare/workers-oauth-provider`: MCP OAuth, consent, PKCE and token storage. MIT.
- `@modelcontextprotocol/sdk`: MCP schemas, client contract and HTTP transport. MIT.
- `better-auth` 1.7.12: email-code identity, native D1 sessions, encrypted OTP storage and database rate limiting. MIT.
- `@xmldom/xmldom`: bounded XML metadata and generated-XHTML parsing. MIT.
- `jszip`: ZIP creation and bounded entry streaming. MIT or GPL-3.0-or-later; Palim uses the MIT option.
- `markdown-it`: restricted Markdown rendering. MIT.
- `pele`: Mermaid parsing and SVG layout. MIT.
- `zod`: input and boundary validation. MIT.

Dependencies retain their own notices. The website self-hosts all four of its font families in `public/fonts/` under the SIL Open Font License, with each licence text kept beside the files: Allo Friendly variable WOFF2 in Latin and Latin-extended subsets (`Allo-OFL.txt`), Manrope variable WOFF2 in Latin and Latin-extended subsets (`Manrope-OFL.txt`), IBM Plex Serif at weights 400 and 600 (`IBMPlexSansSerif-OFL.txt`), and IBM Plex Mono at weights 400 and 500 (`IBMPlexMono-OFL.txt`). [DESIGN.md](../DESIGN.md) owns the family roles. Controls retain local font fallbacks. For rasterized covers, figure artwork and the share image, `src/reading-fonts.ts` embeds OFL Manrope static instances at weights 400, 600 and 800 plus IBM Plex Serif Regular, Latin subset, for cover and share-image titles; reflowable book text remains XHTML and embeds no font. The landing enhancement is served directly as `public/kindle.js` without a bundling step. GitHub Actions downloads a checksum-pinned EPUBCheck distribution for validation, not for inclusion in the Worker.

`npm audit --omit=dev --audit-level=high` is a blocking CI check, not a substitute for source review or a guarantee against future vulnerabilities.

Only one package owns each operation. New packages must remove supported integration or maintenance work rather than create a second publishing or delivery path.
