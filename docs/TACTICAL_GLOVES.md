# Tactical gloves implementation

The character hands in `src/world/soldier.ts` now use procedural Three.js glove geometry:
- padded olive/black palm and wrist cuff
- four separately modeled fingers with proximal and distal segments
- opposing thumb
- raised knuckle guards and strap details

The existing `userData.hand`, `userData.fingers`, `userData.thumb`, `userData.elbow`, and `inw` contract is preserved. `src/world/gunpose.ts` continues to drive hand curl and grip pose; weapon models and weapon animations are not replaced.

The Sketchfab models researched during development are reference options only; their downloadable source meshes were not bundled. The implemented gloves are built from Three.js geometry in the project source and do not require a third-party asset download.
