export const programEventIds = Object.freeze(/** @type {const} */ ({
  openRunway: "runway-open-runway",
  studioLines: "runway-studio-lines",
  horizonLine: "runway-horizon-line",
  afterEight: "runway-after-eight",
  lightStudy: "runway-light-study",
  winterDetails: "runway-winter-details",
  cityInMotion: "runway-city-in-motion",
  textureInFrame: "runway-texture-in-frame",
  newFaces: "runway-new-faces",
  editorialCasting: "runway-editorial-casting",
  firstWalk: "runway-first-walk",
  motionCasting: "runway-motion-casting",
}));

const eventIds = new Set(/** @type {string[]} */ (Object.values(programEventIds)));

/** @param {string} id */
export function isProgramEventId(id) {
  return eventIds.has(id);
}
