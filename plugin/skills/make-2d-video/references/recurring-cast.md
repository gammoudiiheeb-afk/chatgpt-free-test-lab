# Recurring If Invers cast

New projects default to `--cast if-invers`. Use explicit `--cast custom` for a different brand or deliberately unrelated visual identity. Existing projects remain on their original cast until explicitly adapted. Do not migrate an already delivered project just to use this feature.

Import `drawHero`, `drawHeroFace`, `heroGeometry`, `HERO_POSES`, `HERO`, and `CAST` from the generated project `scenes/cast.js`. Use the same hero in every shot, including reaction inserts. Head, face ink, proportions and signature blue scarf are locked; shot poses, expressions, facing, light and framing may vary. Narration does not animate the mouth. Props attach to the returned wrist coordinates.

In `scenes/cast-roster.js`, list stable story IDs once, e.g. `Object.freeze(['guard', 'passenger', 'friend'])`. Call `CAST.draw(g, 'guard', {x:420, y:1320, s:3.6, t, expression:'alert'})` in each shot where that person occurs. Append IDs only; never reuse the same ID for different people or generate random looks per frame. Up to 24 featured supporting IDs get unique color/silhouette combinations. If more extras are needed, use low-detail background silhouettes or author additional distinct characters. Only the protagonist gets his signature scarf. Do not fill solo scenes with extras.

Style review binds the canonical entry and roster. Show solo, close-up and group compositions appropriate to the story, and verify recurring actors at the next cut. Default lighting may vary with the chosen world. Do not add review labels to the finished image.
