// three/addons/geometries/RoundedBoxGeometry.js, for three-lite: rounding is too costly to draw, so it's a box.
import { BoxGeometry } from './three-lite.js';
export class RoundedBoxGeometry extends BoxGeometry {
  constructor(w = 1, h = 1, d = 1) { super(w, h, d); this.type = 'RoundedBoxGeometry'; }
}
