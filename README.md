# mids

An ephemeral, end-to-end encrypted room for two stations. Open a net link at `/r#<secret>` to join the console, then choose a code (Morse, NATO, binary, hex, Caesar, Atbash, or Vigenere) and an output (text always, light for Morse, voice for Morse or NATO). Code and output sync to the other station; tap is a local input toggle for Morse and binary. Keyed codes carry their key inside the encrypted mode envelope. Light output is Morse only and renders inline as a looping white and black flash. Voice output is Morse or NATO only: Morse plays as 600 Hz tones, while NATO words are spoken in a military voice over radio static. Voice playback requires an audio unlock gesture.

The `e2e` development mode uses BroadcastChannel for same-browser testing only. Normal development uses Supabase Realtime.

## Requirements

- Node 22.12 or newer.
- A Supabase project with Realtime enabled.

## Development

```sh
npm install
cp .env.example .env.local
npm run dev
```

Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` in `.env.local`.

## Checks

```sh
npm run typecheck
npm run lint
npm test
npm run format
npm run test:e2e
npm run check:licenses
```

## Service status

`public/status.json` controls the client-side service halt flag. Clients fetch it
without cache on load and every five minutes. A true `halt` blocks establishing
and joining nets. Status retrieval deliberately fails open after a request error
or three second timeout: if the document is missing, invalid, or unreachable, the
client allows access. This is an operational safeguard, not a network-level access
control; a status outage cannot guarantee a global halt.

## Local capture controls

On console routes, the client intercepts copy, cut, paste (except the join link field), drag and drop, context menus, printing, and common screen capture shortcuts. App content is covered by a privacy curtain whenever the window loses focus or the tab is hidden. This is a best-effort local deterrent, not a guarantee: an instant full-screen capture of a focused window, operating system capture tools, browser extensions, external cameras, and developer tools can still capture the screen. No website can technically prevent OS-level screenshots.

## Deployment

Before deploying, replace `REF` in `vercel.json` with your Supabase project
ref. The content security policy allows only that project.

The browser bundle uses only the Supabase publishable key. Never put a service
role key in an environment file or in the bundle.

## Project policies

- [Contributing](CONTRIBUTING.md) and [DCO sign-off](DCO.md)
- [Code of conduct](CODE_OF_CONDUCT.md)
- [Security policy](SECURITY.md) and [security.txt](public/.well-known/security.txt)
- [Abuse policy](docs/ABUSE.md)
- [Trademark notice](TRADEMARK.md) and [brand page](/brand)
- [Third party notices](THIRD_PARTY_NOTICES.md)
- [Changelog](CHANGELOG.md) (v0.1.0)
- [Documentation license](docs/LICENSE.md): CC BY-SA 4.0
- Source code license: GPL-3.0-only

## Screenshots

Landing (1440x900)

[![Landing page at 1440x900](docs/screenshots/landing-1440x900.png)](docs/screenshots/landing-1440x900.png)

Console desktop (1440x900)

[![Console desktop at 1440x900](docs/screenshots/console-1440x900.png)](docs/screenshots/console-1440x900.png)

Console compact (1024x768)

[![Console compact at 1024x768](docs/screenshots/console-1024x768.png)](docs/screenshots/console-1024x768.png)

Console mobile (390x844)

[![Console mobile at 390x844](docs/screenshots/console-390x844.png)](docs/screenshots/console-390x844.png)
