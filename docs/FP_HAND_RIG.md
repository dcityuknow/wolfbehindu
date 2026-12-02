# First-person articulated hand rig

The first-person viewmodel in `src/world/camera.ts` now uses a lightweight hierarchical finger rig instead of block-shaped hand meshes.

## Implementation
- Each viewmodel hand has a palm, padded knuckle strip, cuff, sleeve and individually articulated finger segments.
- Four fingers use three chained `THREE.Bone` joints each; the thumb uses a separate three-bone chain.
- Finger segment meshes are attached to the bone hierarchy, so the existing Three.js scene graph updates their transforms without external animation dependencies.
- The right-hand rig is attached to each weapon viewmodel. The support hand remains driven by the existing reload/reach animation positions.
- Grenade and swimming arms use the same hand construction, preserving the existing camera layer and viewmodel visibility behavior.
- Grip pose keeps the index finger less curled than the other fingers to suggest trigger placement.

## Compatibility
No weapon definitions, muzzle transforms, reload timing, weapon switching, player controls, or third-person soldier rig files were changed in this update. The implementation uses Three.js primitives and `THREE.Bone`; it does not require downloading a GLB or adding a runtime dependency.

## Integration
Replace `src/world/camera.ts` with the updated file, or use the complete project archive. Run `npm ci` and `npm run build` in the project directory before deploying.

## Validation status
The source was reviewed for integration points, but a full TypeScript/Vite build could not be completed in this environment because dependency installation timed out. Run the build locally to confirm against the installed dependency tree.
