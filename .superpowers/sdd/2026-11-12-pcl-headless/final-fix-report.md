# Final fix report

Base: a007e79. The main account service serializes interactive transitions independently of the vault queue, waits for owned cancellation/cleanup, and memoizes cancellation. PCL refresh takes a vault snapshot, waits outside the queue, listens for launch abort, waits for owned cancellation, and commits only if the snapshot and identity remain current. The existing legacy refresh path remains in place. The renderer opens legacy setup only for the explicit missing-client-ID error. Launch passes its signal through the existing account callback.

## Verification

- RED: `npx vitest run tests/pcl-accounts.test.ts` exited 1 before implementation: replacement started two attempts during held cancellation, and list/offline identity timed out during held refresh.
- GREEN: `npx vitest run tests/pcl-accounts.test.ts tests/accounts.test.ts tests/pcl-launch-cancel.test.ts` exited 0 (30 tests): cancellation barrier including concurrent begins, pending refresh and offline/list, cancellation without late save, removal during refresh, and actual LaunchService signal propagation to a controlled provider.
- `npm run typecheck` exited 0.
- `npm run build` exited 0.
- `npx playwright test --config tests/usability.config.ts tests/usability-pcl-login.spec.ts -g "PCL begin rejection"` exited 0 (one test). This renderer regression was added after the implementation and was not independently observed red.

## Scope and isolation

Before editing dirty files, byte copies of `src/main/services/launch.ts` and `src/main/index.ts` were made under `finalfix-backups/`. Their staged blobs were constructed from HEAD, with only the optional signal type, the launch callback call, and the account callback forwarding changed. Existing dirty `game-router.ts` and `shared/types.ts` were not edited or staged. Clean account service, renderer, and focused test files were staged directly. No native or packaging changes were made. The working-tree build and typecheck include the prior WIP; staged launch and index diffs were inspected against HEAD.

## Limits

No real Microsoft authentication, real PCL refresh, native device, browser consent, packaging, or native test was run. The new renderer and launch cancellation tests were not independently observed failing before implementation. Authentication remains patient, with no added deadline. The final staged tree should receive the requested independent review.
