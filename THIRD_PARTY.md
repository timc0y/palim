# Third-party code and fonts

## Rendering

Generated book artwork uses `@cf-wasm/resvg` 0.4.0 and `@resvg/resvg-wasm`
2.6.2 under MPL-2.0. Their source and license are available from
[cf-wasm](https://github.com/fineshopdesign/cf-wasm) and
[resvg-js](https://github.com/thx/resvg-js). The WebAssembly renderer is bundled
without source modifications. The compatibility package also installs resvg-wasm
2.4.1; that legacy entrypoint is not included in Palim's Worker bundle.

## Fonts

Four families ship with the interface, all under the SIL Open Font License. Their copyright and
licence texts are kept next to the files.

- **Manrope** — the reading and embedded artwork face. The woff2 files are in
  `public/fonts/` (`Manrope-Latin.woff2`, `Manrope-Extended.woff2`) with the licence at
  `public/fonts/Manrope-OFL.txt`. `src/reading-fonts.ts` embeds Manrope static instances at weights 400, 600 and 800 from the
  [Google Fonts Manrope source](https://github.com/google/fonts/tree/main/ofl/manrope) for
  generated artwork. EPUB text remains XHTML and does not embed it. The standalone local
  HTML preview embeds its Manrope reading font and includes its full licence notice.
- **IBM Plex Mono** — the interface face for commands, code, hashes, machine addresses, file metadata, manuscript editing and measurement. The
  woff2 files are in `public/fonts/` (`IBMPlexMono-Latin-400.woff2`, `IBMPlexMono-Latin-500.woff2`) with the licence at
  `public/fonts/IBMPlexMono-OFL.txt`, from the [IBM Plex source](https://github.com/IBM/plex).

- **Allo** — the variable UI and display face (`AlloVariableFriendly` 1.2.4, optical size 9–32,
  weights 400–700, roundness fixed at 50). The Latin and Latin-extended WOFF2 subsets are in
  `public/fonts/` (`Allo-Friendly-Latin.woff2`, `Allo-Friendly-Extended.woff2`) with the licence at
  `public/fonts/Allo-OFL.txt`, from [Allo by Josh Puckett](https://allo.joshpuckett.me/).
- **IBM Plex Serif** — the editorial and book reading face. The woff2 files are in
  `public/fonts/` (`IBMPlexSerif-Latin-400.woff2`, `IBMPlexSerif-Latin-600.woff2`) with the licence
  at `public/fonts/IBMPlexSansSerif-OFL.txt`, from the [IBM Plex source](https://github.com/IBM/plex).
  `src/reading-fonts.ts` also embeds IBM Plex Serif Regular, converted without modification from
  the Latin woff2 to TrueType, so generated covers and the share image can set their titles in it.
  The standalone local HTML preview embeds both serif weights and includes the licence notice.
  `scripts/fonts/IBMPlexSerif-Latin-600.ttf` is the semibold weight converted the same way; only
  the build script that draws the share image reads it, and it is not shipped in the Worker.
