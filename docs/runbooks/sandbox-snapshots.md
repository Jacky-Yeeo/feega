# Sandbox snapshots

Only the current base snapshot (`SANDBOX_BASE_SNAPSHOT_ID`) is kept. Project sandboxes are created
not persistent: stopping one keeps no snapshot, and opening a stopped project creates it again from
the base. The reaper deletes every other snapshot older than one hour and logs each as
`delete_snapshot`.

| Case | What to do |
|---|---|
| New base | `npx tsx scripts/sandbox-base.ts`, set the printed id, verify an open, then run the printed `vercel sandbox snapshots delete <old id>` |
| Test or harness sandbox | Delete the sandbox with its snapshots (`sandbox.delete({ deleteOrphanSnapshots: true })`), never a bare stop |
| Check storage | `vercel sandbox snapshots ls`, or `/app/admin/stats/sandboxes` (alert over 5 GB) |
| Clean on demand | `npx tsx scripts/sandbox-clean.ts` lists test and untagged sandboxes and stale snapshots older than 1 h; add `--apply` to delete |
| Leftover snapshot | `vercel sandbox snapshots delete <id>`, or wait for the reaper |

The reaper does the same on every run, with no manual step: sandboxes tagged `feega-parity`, `feega-sweep`, `feega-devtry`, `feega-devtry2` or `feega-e2e`, and any sandbox without the `feega-sandbox` tag, are removed with their snapshots once older than 1 h (`remove_leftover`). The tag list lives in `src/lib/server/cloud-sandbox/leftovers.ts`. An old base is deleted the same way once `SANDBOX_BASE_SNAPSHOT_ID` points to the new one.

## Telemetry from test sandboxes

Parity, sweep and devtry harnesses set `FEEGA_TELEMETRY=0` in the sandbox environment, so test runs never reach `usage_events`. Production Cloud sandboxes get `FEEGA_HOST=cloud-sandbox` from `hostEnv` and are recorded with `host = 'cloud-sandbox'`; the admin stats leave them out of installs. A local build stamped `0.3.0` or `0.0.0` sends nothing unless `FEEGA_TELEMETRY=1`.
