# abuse policy and limits of moderation

> Status: needs legal review before production deployment.

This document describes how abuse reporting works for MIDS, what an operator can and cannot see, and which technical levers exist to mitigate abuse.

## limits of moderation

MIDS nets are end to end encrypted in the browser using HKDF SHA-256 key derivation and AES-256-GCM authenticated encryption.

- **Operators cannot read net traffic.** The Supabase Realtime relay sees only encrypted envelopes, connection timing, and client IP metadata. Operators cannot decrypt messages, inspect plaintext, or verify whether a report matches a specific encrypted envelope.
- **No keyword scanning or AI moderation.** MIDS does not include client or server keyword scanning or AI moderation. Server-side scanning cannot inspect plaintext, and client-side scanning is trivial to bypass and creates false assurance.
- **No accounts, directories, or discovery.** MIDS has no user accounts, net names, public directories, groups, or rebroadcasting. Every net is strictly 1:1.

## structural abuse controls

To reduce misuse without breaking end to end encryption, MIDS enforces the following limits on both send and receive:

- **Strict wire schema:** Only `hello`, `msg`, `ctl`, and `bye` payloads are accepted. Files, images, attachments, HTML, and links (`://`, `www.`, `data:`, `javascript:`) are rejected and dropped.
- **Printable ASCII and length cap:** Message bodies are restricted to printable ASCII and at most 280 characters after stripping control characters.
- **1:1 station cap:** A net admits at most two stations (`ALPHA-1` and `BRAVO-2`). A third station is rejected.
- **Rate limits:** Sending is governed by a token bucket (burst 5, sustained 1 per second), with separate caps for light and voice output.
- **Bounded lifetime and no persistence:** Nets close automatically after 15 minutes of idle time or 4 hours total. Transcripts and keys live only in memory and are cleared on `/wipe` or close.

## how to report abuse

Inside an active net, run `/report` or open **REPORT** from the console rail.

1. The dialog shows a local preview containing only the net identifier, UTC timestamp, station callsigns, and protocol version.
2. Including the last 20 decrypted lines is **off by default** and requires explicit opt-in.
3. Nothing is sent automatically. You can copy the preview with **COPY REPORT** or open a prefilled email draft to `ABUSE_EMAIL` (replace this placeholder with a monitored address before deployment).

Do not publish live net links, secrets, personal data, or decrypted transcripts in public GitHub issues.

## operator levers

Because operators cannot moderate individual encrypted nets by content, effective operator intervention uses service-level controls:

1. **Global halt switch (`public/status.json`):** Setting `{ "halt": true, "message": "..." }` blocks establishing new nets and joining nets on `/r`. Clients fetch `public/status.json` with `cache: no-store` at boot and every 5 minutes. If the fetch fails, clients fail open so an unreachable status file does not silently brick the app; operators should pair this with hosting-level controls if a hard stop is required.
2. **Rotate the Supabase publishable key:** Invalidates active client configuration after redeployment.
3. **Disable Supabase Realtime:** Stops relay broadcast and presence traffic across all nets immediately.
4. **Pause the Supabase project:** Suspends the relay backend at the infrastructure level.

## emergency and certification notice

MIDS is provided as is with no warranty and is not an emergency service. It is not certified for military or government communications. If someone is in immediate danger, contact local emergency services outside MIDS.

## license

This document is licensed under [CC BY-SA 4.0](LICENSE.md).
