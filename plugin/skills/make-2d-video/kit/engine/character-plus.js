// aiTrends character rendering compatibility layer.
// v0.3.1: the previous optional "detailed" pass painted large circles on
// elbows/wrists after drawFigure, making joints look like visible rig markers
// and creating black blobs on labcoats. This was a visual regression.
//
// Restore the ORIGINAL silhouette and hand/arm/coat rendering for EVERY call,
// including existing projects that import drawFigureDetailed(). It is now a
// backwards-compatible alias, not a second drawing pass. No changes to poses,
// outfits, face, camera, shading, props, or render pipeline.
import { drawFigure } from './rig2d.js';

export function drawFigureDetailed(g, figure, opts = {}) {
  if (!figure || !Number.isFinite(figure.x) || !Number.isFinite(figure.y)) {
    throw new TypeError('figure world x/y required');
  }
  // Intentionally ignore legacy ornament/debug options. Never render visible
  // shoulder, elbow, wrist, hip or knee markers in a finished video.
  drawFigure(g, figure);
  return figure;
}
