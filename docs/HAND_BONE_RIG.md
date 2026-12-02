# Finger bone rig

The soldier hands now use a compact procedural tactical-glove mesh with a small `THREE.Bone` hierarchy for each finger. Each of the four fingers has proximal, middle, and distal joints; the thumb has two joints. `curlArm()` drives those joints while the existing `reach()`, `gripHand()`, weapon placement, reload, and weapon-switch systems remain in place.

The linked Three.js `webgl_animation_skinning_blending` demo loads the complete Mixamo Soldier.glb and blends full-body Idle/Walk/Run clips; it does not provide a standalone hand asset or hand-grip animation. This project therefore reuses the bone-driven animation approach on the game's own hands rather than importing or replacing the character.
