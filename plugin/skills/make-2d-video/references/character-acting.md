# Natural Character Acting

The optional engine layer `/engine/acting-v1.js` preserves the existing stick figure rig and Camera V2. Use the story's actual action and geography, not a hard-coded location. The camera should give the audience a clear view of meaningful contacts.

- `groundedWalk(t,{from,to,duration,scale,step,lift})` returns world x, facing, a clean rig pose and per-foot contact flags. Use the same scale for drawing. Plant positions are in world space; speed is driven by path progress. This handles level 2D paths, not stairs or uneven terrain.
- `seatedBeat(t,{seatHeight,duration,standUp})` takes seat height in rig units and keeps feet planted. Align the seat with the final hip at local x = -35 and world y = floor - seatHeight × scale. Mirror when appropriate.
- `handContact(pose,{x,y,facing,scale},target,{side})` tracks a reachable world-space grip and rejects unreachable points. Choose a closer mark or adjust timing rather than stretching the arm.
- `propContact(t,actor,{rest,lift,reachAt,gripAt,liftAt,returnAt,releaseAt,settleAt,side})` returns the updated pose, wrist, playing prop grip point and hold state. Draw the prop exactly once at the returned point, maintaining its visual grip offset across attachment and release. Use authored door geometry to compute the moving handle position.

Keep technical labels, diagnostic overlays and camera explanations out of production previews and exports. Report frame notes in a separate document. Story text is a separate creative decision. See `examples/acting-v1` for a scene authored using these primitives. The library does not infer contacts from unstructured video or certify performance quality.
