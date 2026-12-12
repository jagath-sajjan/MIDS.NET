# changelog

## v0.1.0

Initial public release of MIDS (`mids.jagath.work`), a no-login, 1:1, code-only, end-to-end encrypted field-radio terminal.

### Highlights

- **Fragment-only net links:** Net secrets live solely in `/r#<43-char-base64url>` URL fragments, are cleared via `history.replaceState` to `/r`, and derive the relay topic and `AES-256-GCM` key via `HKDF SHA-256`.
- **Dedicated routes:** Landing (`/`), net console (`/r`), local-only practice mode (`/practice`), and legal/policy routes (`/terms`, `/privacy`, `/about`, `/brand`, `/abuse`).
- **Field-radio console layout:** Single-viewport desktop grid with 40px top strip, fixed-column transcript, 320px right rail, bottom status strip, and mobile bottom tabs (`LOG | SIGNAL | CTRL`).
- **Codes, outputs, and tap input:** Synchronized `CODE` (`MORSE`, `NATO`, `BIN`, `HEX`, `CAESAR`, `ATBASH`, `VIGENERE`) and `OUTPUT` (`TEXT`, `LIGHT`, `VOICE`), local `TYPE / TAP` input toggle, and compact inline light clip with safety opt-in.
- **Safety, reliability, and abuse controls:** Strict `hello`/`msg`/`ctl`/`bye` wire schema, printable ASCII 280-char limit, link/HTML rejection, 1:1 station cap (`ALPHA-1` and `BRAVO-2`), token-bucket rate limits, 15-minute idle / 4-hour total lifetime limits, exponential backoff reconnect, terminal fault boundary, local `/report` preview, and `public/status.json` halt switch.
- **Licensing and CI:** `GPL-3.0-only` source with SPDX header enforcement, `CC BY-SA 4.0` documentation, `TRADEMARK.md`, DCO sign-off check, dependency license check (`THIRD_PARTY_NOTICES.md`), and bundle size check (< 150 KB gzip).
