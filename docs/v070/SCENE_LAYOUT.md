# Scene Layout & Layering mission

Parent: b2d45ee2e544f02ecf64602883a9a2fd47da3253. User-provided review screenshots showed an apparent character standing on passing vehicles and tightly overlapping traffic. The previous preview remains recoverable from its commit and artifact 15652038210. Preserve the ten original reusable asset designs.

Implemented an opt-in, generic layout contract with explicit support zones, world geometry, lane/plane spacing, projected occlusion checks, protected subjects, named attachments, deterministic depth sorting and renderer-side per-frame evidence. Re-authored the five-shot diagnostic using the same core asset renderer. Original problematic coordinates are exercised as a negative regression.

Acceptance: geometry tests, all 432 native frame layout receipts, camera coverage, complete MP4 decode, manual video comparison. No release approval, audio production, or full M002-M010 regression certification implied.
