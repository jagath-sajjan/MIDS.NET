# mids

An ephemeral, end to end encrypted room for two stations.

This repository is under active construction. The first stages add the static
Vite shell, strict tooling and hardened deployment headers.

## Requirements

- Node 22.12 or newer.
- A Supabase project with Realtime enabled.

## Development

```sh
npm install
cp .env.example .env.local
npm run dev
```

Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in `.env.local`.

## Checks

```sh
npm run typecheck
npm run build
```

## Deployment

Before deploying, replace `REF` in `vercel.json` with your Supabase project
ref. The content security policy allows only that project.

The browser bundle uses the anon key only. Never put a service role key in an
environment file or in the bundle.
