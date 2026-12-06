# Environment variable key rotation

Project environment variables are sealed with AES-256-GCM. The keyring is `CLOUD_ENV_KEYS`, a
comma list of `id:base64` pairs, newest first, each key 32 random bytes. New values are sealed
with the first key. Each stored value names the key it was sealed with, so older keys keep
opening old values until they are resealed.

## Rotate

1. Make the new key: `openssl rand -base64 32`.
2. Put it first in `CLOUD_ENV_KEYS`, keeping the old ones: `k2:<new>,k1:<old>`. Deploy.
3. Dry run, with the same `CLOUD_ENV_KEYS`, `PUBLIC_SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`
   in the environment: `node scripts/env-reseal.mjs`. It prints counts only.
4. Apply: `node scripts/env-reseal.mjs --apply`. Run it again until it reports `0 to reseal`
   (one run handles at most 1000 rows).
5. `unreadable` must be 0. A non-zero count means rows no key in the ring opens. Do not drop
   the old key yet, and find which key they were sealed with.
6. Remove the old key from `CLOUD_ENV_KEYS` and deploy.

## What breaks if

- The ring has no key for a stored value: a sandbox for that project refuses to start with
  "Variable NAME is unreadable". Add the old key back, or have an owner replace the variable.
- `CLOUD_ENV_KEYS` is missing while rows exist: every such sandbox refuses to start with
  "Environment variables can't be decrypted right now". Restore the setting.

Keep `CLOUD_ENV_KEYS` out of the environment scope that holds `SUPABASE_SERVICE_ROLE_KEY` where
the host allows it. Never paste a value or a key into an issue or a log.
