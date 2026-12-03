# M008 — v0.7.0 release candidate

User-approved parent: b8da630cd74f62ef76200ff37e5aa359e0941163 (M007). Accepted M007 run 47127782839, landscape artifact 15735041967 and portrait artifact 15733593127. Preserve original artifacts. All M002–M006 workflows passed. Accepted caveats: the silent 40-second diagnostic is not full production audio validation; three landscape framing warnings; historical decoded-pixel differences in M003 portrait (SSIM 0.995656) and M004 portrait (SSIM 0.997367) were not conclusively attributed to encoding; no real-time human playback certification.

M008 changes only release identity, upgrade history, migration allowlist and release documentation/tests. No engine, audio painter, renderer or accepted example changes. Exact historical manifests for published v0.5.3, accepted v0.6.0 and approved M007 preview are recognized. Explicit migration retains intact intake and archives old state, retains source media and reviews, invalidates downstream approval and tokens, and marks delivery stale. Unknown managed modifications block upgrade.

Gate: exact-source archive, clean and repeatable installation, three upgrade paths with six real manager-state fixtures, conflict refusal, all installed-kit runtime tests, dual-aspect native managed A/V integration including synthetic narration/approved audio integrity and premature delivery rejection, plus fresh M002–M007 regressions on exact candidate SHA. Download and inspect evidence before technical acceptance; report any decoded-pixel discrepancy rather than declaring byte equality without checking. Package is a candidate, not a published GitHub release. No main or stable branch changes. User approval required before publication.

Limitations: GitHub Ubuntu runner, short visual and A/V diagnostics, no Windows/macOS execution or arbitrary long-form artistic certification. The 57-item inventory includes planning-only entries, not 57 independently renderable native assets.

### CI-only dependency correction

Run 47133425324: package job passed, both installed A/V jobs failed before speech fixture creation with FileNotFoundError: espeak-ng. Install and verify the existing fixture's local eSpeak NG dependency explicitly on the integration runners, without changing the plugin payload, fixture or acceptance assertions. Preserve the original package/regression evidence and independently compare the plugin subtree identity before reusing any regression result. No delivery approval from the failed run.
