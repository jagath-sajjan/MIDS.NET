# mids

An ephemeral, end-to-end encrypted room for two stations. Open `/r?room=alpha` to join a full-screen room, then choose Morse, Tap, Light, or Voice. The selected mode is synced to the other station. Tap lets you enter Morse with a hold key. Light messages render inline as a compact client-side clip with white dots, white dashes, and dim grey intervals; clip animation requires an explicit safety opt-in on each station. Voice playback requires an audio unlock gesture.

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
npm run build
```

## Deployment

Before deploying, replace `REF` in `vercel.json` with your Supabase project
ref. The content security policy allows only that project.

The browser bundle uses only the Supabase publishable key. Never put a service
role key in an environment file or in the bundle.
