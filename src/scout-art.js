export const scoutArt = {
  frameSize: 256,
  columns: 5,
  steps: 12,
  origin: { x: 64, y: 62 },
  pivot: { x: 64, y: 41 },
  muzzleY: 10.5,
  scale: 1.42,
};

export function scoutPose(angle) {
  return Math.max(0, Math.min(scoutArt.steps, Math.round((angle + Math.PI) * scoutArt.steps / Math.PI)));
}

export function scoutTurn(pose) {
  return (pose / scoutArt.steps - .5) * Math.PI;
}
