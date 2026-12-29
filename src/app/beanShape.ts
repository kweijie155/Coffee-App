// The app's own bean, upright on the app icon's grid of 512, around its middle: the
// lit half, the other one, and the seam between them.
const SHAPES = {
  long: { rx: 128, ry: 178, seam: 'M256 78c-60 72 60 122 0 178s-60 106 0 178' },
  round: { rx: 150, ry: 168, seam: 'M256 88c-16 57 16 111 0 168s-16 111 0 168' },
};
export const HOW_IT_LIES = 38; // degrees, as on the app icon

export function beanShape(round: boolean) {
  const { rx, ry, seam } = SHAPES[round ? 'round' : 'long'];
  const half = (sweep: 0 | 1) => `${seam}A${rx} ${ry} 0 0 ${sweep} 256 ${256 - ry}Z`;
  return { rx, ry, seam, lit: half(1), dim: half(0), shine: `M${256 - rx * 0.62} ${256 - ry * 0.52}q${-rx * 0.24} ${ry * 0.42} ${-rx * 0.06} ${ry * 0.86}` };
}
