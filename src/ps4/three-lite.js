// three-lite: just enough of the three.js API for this game, drawn without WebGL.
// The scene graph, maths and shapes behave like three's; the renderer (render2d.js) draws
// flat-shaded polygons on a Canvas 2D context, back to front.
import { CanvasRenderer } from './render2d.js';

export const REVISION = 'lite';
export const FrontSide = 0, BackSide = 1, DoubleSide = 2;
export const NoBlending = 0, NormalBlending = 1, AdditiveBlending = 2;
export const SRGBColorSpace = 'srgb', LinearSRGBColorSpace = 'srgb-linear', NoColorSpace = '';
export const RepeatWrapping = 1000, ClampToEdgeWrapping = 1001, MirroredRepeatWrapping = 1002;
export const NearestFilter = 1003, LinearFilter = 1006, LinearMipmapLinearFilter = 1008;
export const RedFormat = 1028, RGBAFormat = 1023, UnsignedByteType = 1009;
export const NoToneMapping = 0, ACESFilmicToneMapping = 4;
export const MathUtils = { DEG2RAD: Math.PI / 180, RAD2DEG: 180 / Math.PI, clamp: (v, a, b) => Math.max(a, Math.min(b, v)), lerp: (a, b, t) => a + (b - a) * t };

// ------------------------------------------------ colours (stored linear, like three)
const s2l = (c) => (c < 0.04045 ? c * 0.0773993808 : Math.pow(c * 0.9478672986 + 0.0521327014, 2.4));
const l2s = (c) => (c < 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 0.41666) - 0.055);
const S2L = new Float32Array(256); for (let i = 0; i < 256; i++) S2L[i] = s2l(i / 255);
const c255 = (v) => Math.max(0, Math.min(255, Math.round(v * 255)));
const NAMED = { white: 0xffffff, black: 0x000000, red: 0xff0000, green: 0x008000, blue: 0x0000ff, yellow: 0xffff00, gray: 0x808080, grey: 0x808080, pink: 0xffc0cb, orange: 0xffa500 };
export class Color {
  constructor(r, g, b) {
    this.isColor = true; this.r = 1; this.g = 1; this.b = 1;
    if (g === undefined && b === undefined) { if (r !== undefined) this.set(r); } else this.setRGB(r, g, b);
  }
  set(v) { if (v && v.isColor) this.copy(v); else if (typeof v === 'number') this.setHex(v); else if (typeof v === 'string') this.setStyle(v); return this; }
  setHex(h) { h = Math.floor(h); this.r = S2L[(h >> 16) & 255]; this.g = S2L[(h >> 8) & 255]; this.b = S2L[h & 255]; return this; }
  setRGB(r, g, b) { this.r = r; this.g = g; this.b = b; return this; }
  setStyle(s) {
    s = s.trim();
    let m = /^#([0-9a-f]{6})$/i.exec(s); if (m) return this.setHex(parseInt(m[1], 16));
    m = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/i.exec(s); if (m) return this.setHex(parseInt(m[1] + m[1] + m[2] + m[2] + m[3] + m[3], 16));
    m = /^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)/i.exec(s); if (m) { this.r = s2l(+m[1] / 255); this.g = s2l(+m[2] / 255); this.b = s2l(+m[3] / 255); return this; }
    if (NAMED[s.toLowerCase()] !== undefined) return this.setHex(NAMED[s.toLowerCase()]);
    return this;
  }
  setHSL(h, s, l) {
    h = ((h % 1) + 1) % 1; s = Math.max(0, Math.min(1, s)); l = Math.max(0, Math.min(1, l));
    const hue = (p, q, t) => { if (t < 0) t += 1; if (t > 1) t -= 1; if (t < 1 / 6) return p + (q - p) * 6 * t; if (t < 1 / 2) return q; if (t < 2 / 3) return p + (q - p) * 6 * (2 / 3 - t); return p; };
    if (s === 0) { this.r = this.g = this.b = s2l(l); return this; }
    const p = l <= 0.5 ? l * (1 + s) : l + s - l * s, q = 2 * l - p;
    this.r = s2l(hue(q, p, h + 1 / 3)); this.g = s2l(hue(q, p, h)); this.b = s2l(hue(q, p, h - 1 / 3));
    return this;
  }
  getHex() { return (c255(l2s(this.r)) << 16) ^ (c255(l2s(this.g)) << 8) ^ c255(l2s(this.b)); }
  getHexString() { return ('000000' + this.getHex().toString(16)).slice(-6); }
  getStyle() { return 'rgb(' + c255(l2s(this.r)) + ',' + c255(l2s(this.g)) + ',' + c255(l2s(this.b)) + ')'; }
  copy(c) { this.r = c.r; this.g = c.g; this.b = c.b; return this; }
  clone() { return new Color().copy(this); }
  lerp(c, t) { this.r += (c.r - this.r) * t; this.g += (c.g - this.g) * t; this.b += (c.b - this.b) * t; return this; }
  lerpColors(a, b, t) { this.r = a.r + (b.r - a.r) * t; this.g = a.g + (b.g - a.g) * t; this.b = a.b + (b.b - a.b) * t; return this; }
  multiplyScalar(s) { this.r *= s; this.g *= s; this.b *= s; return this; }
  multiply(c) { this.r *= c.r; this.g *= c.g; this.b *= c.b; return this; }
  add(c) { this.r += c.r; this.g += c.g; this.b += c.b; return this; }
  equals(c) { return c.r === this.r && c.g === this.g && c.b === this.b; }
}

// ------------------------------------------------ vectors, rotations, matrices
export class Vector2 {
  constructor(x = 0, y = 0) { this.x = x; this.y = y; this.isVector2 = true; }
  set(x, y) { this.x = x; this.y = y; return this; }
  copy(v) { this.x = v.x; this.y = v.y; return this; }
  clone() { return new Vector2(this.x, this.y); }
}
export class Vector3 {
  constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; this.isVector3 = true; }
  set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }
  setScalar(s) { this.x = this.y = this.z = s; return this; }
  copy(v) { this.x = v.x; this.y = v.y; this.z = v.z; return this; }
  clone() { return new Vector3(this.x, this.y, this.z); }
  add(v) { this.x += v.x; this.y += v.y; this.z += v.z; return this; }
  addVectors(a, b) { this.x = a.x + b.x; this.y = a.y + b.y; this.z = a.z + b.z; return this; }
  addScaledVector(v, s) { this.x += v.x * s; this.y += v.y * s; this.z += v.z * s; return this; }
  sub(v) { this.x -= v.x; this.y -= v.y; this.z -= v.z; return this; }
  subVectors(a, b) { this.x = a.x - b.x; this.y = a.y - b.y; this.z = a.z - b.z; return this; }
  multiplyScalar(s) { this.x *= s; this.y *= s; this.z *= s; return this; }
  multiply(v) { this.x *= v.x; this.y *= v.y; this.z *= v.z; return this; }
  divideScalar(s) { return this.multiplyScalar(1 / s); }
  negate() { this.x = -this.x; this.y = -this.y; this.z = -this.z; return this; }
  dot(v) { return this.x * v.x + this.y * v.y + this.z * v.z; }
  cross(v) { return this.crossVectors(this, v); }
  crossVectors(a, b) { const ax = a.x, ay = a.y, az = a.z, bx = b.x, by = b.y, bz = b.z; this.x = ay * bz - az * by; this.y = az * bx - ax * bz; this.z = ax * by - ay * bx; return this; }
  lengthSq() { return this.x * this.x + this.y * this.y + this.z * this.z; }
  length() { return Math.sqrt(this.lengthSq()); }
  normalize() { return this.divideScalar(this.length() || 1); }
  setLength(l) { return this.normalize().multiplyScalar(l); }
  distanceToSquared(v) { const dx = this.x - v.x, dy = this.y - v.y, dz = this.z - v.z; return dx * dx + dy * dy + dz * dz; }
  distanceTo(v) { return Math.sqrt(this.distanceToSquared(v)); }
  lerp(v, t) { this.x += (v.x - this.x) * t; this.y += (v.y - this.y) * t; this.z += (v.z - this.z) * t; return this; }
  lerpVectors(a, b, t) { this.x = a.x + (b.x - a.x) * t; this.y = a.y + (b.y - a.y) * t; this.z = a.z + (b.z - a.z) * t; return this; }
  min(v) { this.x = Math.min(this.x, v.x); this.y = Math.min(this.y, v.y); this.z = Math.min(this.z, v.z); return this; }
  max(v) { this.x = Math.max(this.x, v.x); this.y = Math.max(this.y, v.y); this.z = Math.max(this.z, v.z); return this; }
  equals(v) { return v.x === this.x && v.y === this.y && v.z === this.z; }
  applyMatrix4(m) {
    const x = this.x, y = this.y, z = this.z, e = m.elements;
    const w = 1 / (e[3] * x + e[7] * y + e[11] * z + e[15] || 1);
    this.x = (e[0] * x + e[4] * y + e[8] * z + e[12]) * w;
    this.y = (e[1] * x + e[5] * y + e[9] * z + e[13]) * w;
    this.z = (e[2] * x + e[6] * y + e[10] * z + e[14]) * w;
    return this;
  }
  transformDirection(m) { const x = this.x, y = this.y, z = this.z, e = m.elements; this.x = e[0] * x + e[4] * y + e[8] * z; this.y = e[1] * x + e[5] * y + e[9] * z; this.z = e[2] * x + e[6] * y + e[10] * z; return this.normalize(); }
  applyQuaternion(q) {
    const vx = this.x, vy = this.y, vz = this.z, qx = q.x, qy = q.y, qz = q.z, qw = q.w;
    const tx = 2 * (qy * vz - qz * vy), ty = 2 * (qz * vx - qx * vz), tz = 2 * (qx * vy - qy * vx);
    this.x = vx + qw * tx + qy * tz - qz * ty; this.y = vy + qw * ty + qz * tx - qx * tz; this.z = vz + qw * tz + qx * ty - qy * tx;
    return this;
  }
  applyEuler(e) { return this.applyQuaternion(new Quaternion().setFromEuler(e)); }
  setFromMatrixPosition(m) { const e = m.elements; this.x = e[12]; this.y = e[13]; this.z = e[14]; return this; }
  project(camera) { camera.updateMatrixWorld(); return this.applyMatrix4(camera.matrixWorldInverse).applyMatrix4(camera.projectionMatrix); }
  unproject(camera) { return this.applyMatrix4(new Matrix4().copy(camera.projectionMatrix).invert()).applyMatrix4(camera.matrixWorld); }
  toArray(a = [], o = 0) { a[o] = this.x; a[o + 1] = this.y; a[o + 2] = this.z; return a; }
  fromArray(a, o = 0) { this.x = a[o]; this.y = a[o + 1]; this.z = a[o + 2]; return this; }
}
export class Euler {
  constructor(x = 0, y = 0, z = 0, order = 'XYZ') { this._x = x; this._y = y; this._z = z; this._order = order; this.isEuler = true; this.v = 0; }
  get x() { return this._x; } set x(v) { this._x = v; this.v++; }
  get y() { return this._y; } set y(v) { this._y = v; this.v++; }
  get z() { return this._z; } set z(v) { this._z = v; this.v++; }
  get order() { return this._order; } set order(v) { this._order = v; this.v++; }
  set(x, y, z, order) { this._x = x; this._y = y; this._z = z; if (order) this._order = order; this.v++; return this; }
  copy(e) { this._x = e._x; this._y = e._y; this._z = e._z; this._order = e._order; this.v++; return this; }
  clone() { return new Euler(this._x, this._y, this._z, this._order); }
  setFromRotationMatrix(m, order = this._order) {
    const te = m.elements, m11 = te[0], m12 = te[4], m13 = te[8], m21 = te[1], m22 = te[5], m23 = te[9], m31 = te[2], m32 = te[6], m33 = te[10];
    const cl = (v) => Math.max(-1, Math.min(1, v));
    if (order === 'YXZ') {
      this._x = Math.asin(-cl(m23));
      if (Math.abs(m23) < 0.9999999) { this._y = Math.atan2(m13, m33); this._z = Math.atan2(m21, m22); } else { this._y = Math.atan2(-m31, m11); this._z = 0; }
    } else {
      this._y = Math.asin(cl(m13));
      if (Math.abs(m13) < 0.9999999) { this._x = Math.atan2(-m23, m33); this._z = Math.atan2(-m12, m11); } else { this._x = Math.atan2(m32, m22); this._z = 0; }
    }
    this._order = order; this.v++;
    return this;
  }
}
export class Quaternion {
  constructor(x = 0, y = 0, z = 0, w = 1) { this.x = x; this.y = y; this.z = z; this.w = w; this.isQuaternion = true; }
  set(x, y, z, w) { this.x = x; this.y = y; this.z = z; this.w = w; return this; }
  copy(q) { this.x = q.x; this.y = q.y; this.z = q.z; this.w = q.w; return this; }
  clone() { return new Quaternion(this.x, this.y, this.z, this.w); }
  setFromEuler(e) {
    const x = e.x, y = e.y, z = e.z, o = e.order;
    const c1 = Math.cos(x / 2), c2 = Math.cos(y / 2), c3 = Math.cos(z / 2), s1 = Math.sin(x / 2), s2 = Math.sin(y / 2), s3 = Math.sin(z / 2);
    if (o === 'YXZ') { this.x = s1 * c2 * c3 + c1 * s2 * s3; this.y = c1 * s2 * c3 - s1 * c2 * s3; this.z = c1 * c2 * s3 - s1 * s2 * c3; this.w = c1 * c2 * c3 + s1 * s2 * s3; }
    else { this.x = s1 * c2 * c3 + c1 * s2 * s3; this.y = c1 * s2 * c3 - s1 * c2 * s3; this.z = c1 * c2 * s3 + s1 * s2 * c3; this.w = c1 * c2 * c3 - s1 * s2 * s3; }
    return this;
  }
  multiply(q) { return this.multiplyQuaternions(this, q); }
  multiplyQuaternions(a, b) {
    const qax = a.x, qay = a.y, qaz = a.z, qaw = a.w, qbx = b.x, qby = b.y, qbz = b.z, qbw = b.w;
    this.x = qax * qbw + qaw * qbx + qay * qbz - qaz * qby; this.y = qay * qbw + qaw * qby + qaz * qbx - qax * qbz;
    this.z = qaz * qbw + qaw * qbz + qax * qby - qay * qbx; this.w = qaw * qbw - qax * qbx - qay * qby - qaz * qbz;
    return this;
  }
  setFromRotationMatrix(m) {
    const te = m.elements, m11 = te[0], m12 = te[4], m13 = te[8], m21 = te[1], m22 = te[5], m23 = te[9], m31 = te[2], m32 = te[6], m33 = te[10], tr = m11 + m22 + m33;
    if (tr > 0) { const s = 0.5 / Math.sqrt(tr + 1); this.w = 0.25 / s; this.x = (m32 - m23) * s; this.y = (m13 - m31) * s; this.z = (m21 - m12) * s; }
    else if (m11 > m22 && m11 > m33) { const s = 2 * Math.sqrt(1 + m11 - m22 - m33); this.w = (m32 - m23) / s; this.x = 0.25 * s; this.y = (m12 + m21) / s; this.z = (m13 + m31) / s; }
    else if (m22 > m33) { const s = 2 * Math.sqrt(1 + m22 - m11 - m33); this.w = (m13 - m31) / s; this.x = (m12 + m21) / s; this.y = 0.25 * s; this.z = (m23 + m32) / s; }
    else { const s = 2 * Math.sqrt(1 + m33 - m11 - m22); this.w = (m21 - m12) / s; this.x = (m13 + m31) / s; this.y = (m23 + m32) / s; this.z = 0.25 * s; }
    return this;
  }
}
export class Matrix4 {
  constructor() { this.elements = new Float64Array(16); this.elements[0] = this.elements[5] = this.elements[10] = this.elements[15] = 1; this.isMatrix4 = true; }
  identity() { const e = this.elements; e.fill(0); e[0] = e[5] = e[10] = e[15] = 1; return this; }
  copy(m) { this.elements.set(m.elements); return this; }
  clone() { return new Matrix4().copy(this); }
  multiply(m) { return this.multiplyMatrices(this, m); }
  premultiply(m) { return this.multiplyMatrices(m, this); }
  multiplyMatrices(a, b) {
    const ae = a.elements, be = b.elements, te = this.elements;
    const a11 = ae[0], a12 = ae[4], a13 = ae[8], a14 = ae[12], a21 = ae[1], a22 = ae[5], a23 = ae[9], a24 = ae[13];
    const a31 = ae[2], a32 = ae[6], a33 = ae[10], a34 = ae[14], a41 = ae[3], a42 = ae[7], a43 = ae[11], a44 = ae[15];
    const b11 = be[0], b12 = be[4], b13 = be[8], b14 = be[12], b21 = be[1], b22 = be[5], b23 = be[9], b24 = be[13];
    const b31 = be[2], b32 = be[6], b33 = be[10], b34 = be[14], b41 = be[3], b42 = be[7], b43 = be[11], b44 = be[15];
    te[0] = a11 * b11 + a12 * b21 + a13 * b31 + a14 * b41; te[4] = a11 * b12 + a12 * b22 + a13 * b32 + a14 * b42; te[8] = a11 * b13 + a12 * b23 + a13 * b33 + a14 * b43; te[12] = a11 * b14 + a12 * b24 + a13 * b34 + a14 * b44;
    te[1] = a21 * b11 + a22 * b21 + a23 * b31 + a24 * b41; te[5] = a21 * b12 + a22 * b22 + a23 * b32 + a24 * b42; te[9] = a21 * b13 + a22 * b23 + a23 * b33 + a24 * b43; te[13] = a21 * b14 + a22 * b24 + a23 * b34 + a24 * b44;
    te[2] = a31 * b11 + a32 * b21 + a33 * b31 + a34 * b41; te[6] = a31 * b12 + a32 * b22 + a33 * b32 + a34 * b42; te[10] = a31 * b13 + a32 * b23 + a33 * b33 + a34 * b43; te[14] = a31 * b14 + a32 * b24 + a33 * b34 + a34 * b44;
    te[3] = a41 * b11 + a42 * b21 + a43 * b31 + a44 * b41; te[7] = a41 * b12 + a42 * b22 + a43 * b32 + a44 * b42; te[11] = a41 * b13 + a42 * b23 + a43 * b33 + a44 * b43; te[15] = a41 * b14 + a42 * b24 + a43 * b34 + a44 * b44;
    return this;
  }
  // position, rotation (an Euler, read directly), scale
  composeEuler(p, r, s) {
    const te = this.elements, x = r._x, y = r._y, z = r._z;
    const a = Math.cos(x), b = Math.sin(x), c = Math.cos(y), d = Math.sin(y), e = Math.cos(z), f = Math.sin(z);
    if (r._order === 'YXZ') {
      const ce = c * e, cf = c * f, de = d * e, df = d * f;
      te[0] = ce + df * b; te[4] = de * b - cf; te[8] = a * d;
      te[1] = a * f; te[5] = a * e; te[9] = -b;
      te[2] = cf * b - de; te[6] = df + ce * b; te[10] = a * c;
    } else {
      const ae = a * e, af = a * f, be = b * e, bf = b * f;
      te[0] = c * e; te[4] = -c * f; te[8] = d;
      te[1] = af + be * d; te[5] = ae - bf * d; te[9] = -b * c;
      te[2] = bf - ae * d; te[6] = be + af * d; te[10] = a * c;
    }
    const sx = s.x, sy = s.y, sz = s.z;
    te[0] *= sx; te[1] *= sx; te[2] *= sx; te[4] *= sy; te[5] *= sy; te[6] *= sy; te[8] *= sz; te[9] *= sz; te[10] *= sz;
    te[3] = 0; te[7] = 0; te[11] = 0; te[12] = p.x; te[13] = p.y; te[14] = p.z; te[15] = 1;
    return this;
  }
  compose(p, q, s) {
    const te = this.elements, x = q.x, y = q.y, z = q.z, w = q.w, x2 = x + x, y2 = y + y, z2 = z + z;
    const xx = x * x2, xy = x * y2, xz = x * z2, yy = y * y2, yz = y * z2, zz = z * z2, wx = w * x2, wy = w * y2, wz = w * z2, sx = s.x, sy = s.y, sz = s.z;
    te[0] = (1 - (yy + zz)) * sx; te[1] = (xy + wz) * sx; te[2] = (xz - wy) * sx; te[3] = 0;
    te[4] = (xy - wz) * sy; te[5] = (1 - (xx + zz)) * sy; te[6] = (yz + wx) * sy; te[7] = 0;
    te[8] = (xz + wy) * sz; te[9] = (yz - wx) * sz; te[10] = (1 - (xx + yy)) * sz; te[11] = 0;
    te[12] = p.x; te[13] = p.y; te[14] = p.z; te[15] = 1;
    return this;
  }
  makeTranslation(x, y, z) { this.identity(); const e = this.elements; if (x && x.isVector3) { e[12] = x.x; e[13] = x.y; e[14] = x.z; } else { e[12] = x; e[13] = y; e[14] = z; } return this; }
  makeScale(x, y, z) { this.identity(); const e = this.elements; e[0] = x; e[5] = y; e[10] = z; return this; }
  makeRotationX(t) { this.identity(); const e = this.elements, c = Math.cos(t), s = Math.sin(t); e[5] = c; e[6] = s; e[9] = -s; e[10] = c; return this; }
  makeRotationY(t) { this.identity(); const e = this.elements, c = Math.cos(t), s = Math.sin(t); e[0] = c; e[2] = -s; e[8] = s; e[10] = c; return this; }
  makeRotationZ(t) { this.identity(); const e = this.elements, c = Math.cos(t), s = Math.sin(t); e[0] = c; e[1] = s; e[4] = -s; e[5] = c; return this; }
  makeRotationFromQuaternion(q) { return this.compose(new Vector3(), q, new Vector3(1, 1, 1)); }
  makeRotationFromEuler(e) { return this.composeEuler(new Vector3(), e, new Vector3(1, 1, 1)); }
  setPosition(x, y, z) { const e = this.elements; if (x.isVector3) { e[12] = x.x; e[13] = x.y; e[14] = x.z; } else { e[12] = x; e[13] = y; e[14] = z; } return this; }
  getMaxScaleOnAxis() { const e = this.elements; return Math.sqrt(Math.max(e[0] * e[0] + e[1] * e[1] + e[2] * e[2], e[4] * e[4] + e[5] * e[5] + e[6] * e[6], e[8] * e[8] + e[9] * e[9] + e[10] * e[10])); }
  determinant() {
    const te = this.elements, n11 = te[0], n12 = te[4], n13 = te[8], n14 = te[12], n21 = te[1], n22 = te[5], n23 = te[9], n24 = te[13], n31 = te[2], n32 = te[6], n33 = te[10], n34 = te[14], n41 = te[3], n42 = te[7], n43 = te[11], n44 = te[15];
    return n41 * (+n14 * n23 * n32 - n13 * n24 * n32 - n14 * n22 * n33 + n12 * n24 * n33 + n13 * n22 * n34 - n12 * n23 * n34) + n42 * (+n11 * n23 * n34 - n11 * n24 * n33 + n14 * n21 * n33 - n13 * n21 * n34 + n13 * n24 * n31 - n14 * n23 * n31) + n43 * (+n11 * n24 * n32 - n11 * n22 * n34 - n14 * n21 * n32 + n12 * n21 * n34 + n14 * n22 * n31 - n12 * n24 * n31) + n44 * (-n13 * n22 * n31 - n11 * n23 * n32 + n11 * n22 * n33 + n13 * n21 * n32 - n12 * n21 * n33 + n12 * n23 * n31);
  }
  invert() {
    const te = this.elements;
    const n11 = te[0], n21 = te[1], n31 = te[2], n41 = te[3], n12 = te[4], n22 = te[5], n32 = te[6], n42 = te[7], n13 = te[8], n23 = te[9], n33 = te[10], n43 = te[11], n14 = te[12], n24 = te[13], n34 = te[14], n44 = te[15];
    const t11 = n23 * n34 * n42 - n24 * n33 * n42 + n24 * n32 * n43 - n22 * n34 * n43 - n23 * n32 * n44 + n22 * n33 * n44;
    const t12 = n14 * n33 * n42 - n13 * n34 * n42 - n14 * n32 * n43 + n12 * n34 * n43 + n13 * n32 * n44 - n12 * n33 * n44;
    const t13 = n13 * n24 * n42 - n14 * n23 * n42 + n14 * n22 * n43 - n12 * n24 * n43 - n13 * n22 * n44 + n12 * n23 * n44;
    const t14 = n14 * n23 * n32 - n13 * n24 * n32 - n14 * n22 * n33 + n12 * n24 * n33 + n13 * n22 * n34 - n12 * n23 * n34;
    const det = n11 * t11 + n21 * t12 + n31 * t13 + n41 * t14;
    if (det === 0) { te.fill(0); return this; }
    const di = 1 / det;
    te[0] = t11 * di; te[1] = (n24 * n33 * n41 - n23 * n34 * n41 - n24 * n31 * n43 + n21 * n34 * n43 + n23 * n31 * n44 - n21 * n33 * n44) * di;
    te[2] = (n22 * n34 * n41 - n24 * n32 * n41 + n24 * n31 * n42 - n21 * n34 * n42 - n22 * n31 * n44 + n21 * n32 * n44) * di;
    te[3] = (n23 * n32 * n41 - n22 * n33 * n41 - n23 * n31 * n42 + n21 * n33 * n42 + n22 * n31 * n43 - n21 * n32 * n43) * di;
    te[4] = t12 * di; te[5] = (n13 * n34 * n41 - n14 * n33 * n41 + n14 * n31 * n43 - n11 * n34 * n43 - n13 * n31 * n44 + n11 * n33 * n44) * di;
    te[6] = (n14 * n32 * n41 - n12 * n34 * n41 - n14 * n31 * n42 + n11 * n34 * n42 + n12 * n31 * n44 - n11 * n32 * n44) * di;
    te[7] = (n12 * n33 * n41 - n13 * n32 * n41 + n13 * n31 * n42 - n11 * n33 * n42 - n12 * n31 * n43 + n11 * n32 * n43) * di;
    te[8] = t13 * di; te[9] = (n14 * n23 * n41 - n13 * n24 * n41 - n14 * n21 * n43 + n11 * n24 * n43 + n13 * n21 * n44 - n11 * n23 * n44) * di;
    te[10] = (n12 * n24 * n41 - n14 * n22 * n41 + n14 * n21 * n42 - n11 * n24 * n42 - n12 * n21 * n44 + n11 * n22 * n44) * di;
    te[11] = (n13 * n22 * n41 - n12 * n23 * n41 - n13 * n21 * n42 + n11 * n23 * n42 + n12 * n21 * n43 - n11 * n22 * n43) * di;
    te[12] = t14 * di; te[13] = (n13 * n24 * n31 - n14 * n23 * n31 + n14 * n21 * n33 - n11 * n24 * n33 - n13 * n21 * n34 + n11 * n23 * n34) * di;
    te[14] = (n14 * n22 * n31 - n12 * n24 * n31 - n14 * n21 * n32 + n11 * n24 * n32 + n12 * n21 * n34 - n11 * n22 * n34) * di;
    te[15] = (n12 * n23 * n31 - n13 * n22 * n31 + n13 * n21 * n32 - n11 * n23 * n32 - n12 * n21 * n33 + n11 * n22 * n33) * di;
    return this;
  }
  makePerspective(left, right, top, bottom, near, far) {
    const te = this.elements, x = 2 * near / (right - left), y = 2 * near / (top - bottom);
    const a = (right + left) / (right - left), b = (top + bottom) / (top - bottom), c = -(far + near) / (far - near), d = -2 * far * near / (far - near);
    te[0] = x; te[4] = 0; te[8] = a; te[12] = 0; te[1] = 0; te[5] = y; te[9] = b; te[13] = 0;
    te[2] = 0; te[6] = 0; te[10] = c; te[14] = d; te[3] = 0; te[7] = 0; te[11] = -1; te[15] = 0;
    return this;
  }
}
export class Sphere {
  constructor(center = new Vector3(), radius = -1) { this.center = center; this.radius = radius; this.isSphere = true; }
  set(c, r) { this.center.copy(c); this.radius = r; return this; }
  copy(s) { this.center.copy(s.center); this.radius = s.radius; return this; }
  clone() { return new Sphere(this.center.clone(), this.radius); }
}
export class Box3 {
  constructor(min = new Vector3(Infinity, Infinity, Infinity), max = new Vector3(-Infinity, -Infinity, -Infinity)) { this.min = min; this.max = max; this.isBox3 = true; }
  makeEmpty() { this.min.set(Infinity, Infinity, Infinity); this.max.set(-Infinity, -Infinity, -Infinity); return this; }
  isEmpty() { return this.max.x < this.min.x || this.max.y < this.min.y || this.max.z < this.min.z; }
  expandByPoint(p) { this.min.min(p); this.max.max(p); return this; }
  getCenter(v) { return this.isEmpty() ? v.set(0, 0, 0) : v.addVectors(this.min, this.max).multiplyScalar(0.5); }
  getSize(v) { return this.isEmpty() ? v.set(0, 0, 0) : v.subVectors(this.max, this.min); }
  clampPoint(p, t) { return t.copy(p).max(this.min).min(this.max); }
  containsPoint(p) { return p.x >= this.min.x && p.x <= this.max.x && p.y >= this.min.y && p.y <= this.max.y && p.z >= this.min.z && p.z <= this.max.z; }
  setFromObject(o) {
    this.makeEmpty(); o.updateWorldMatrix(true, true);
    const v = new Vector3();
    o.traverse((c) => {
      if (!c.geometry || c.isPoints) return;
      const bb = geoBox(c.geometry); if (!bb) return;
      for (let i = 0; i < 8; i++) { v.set(i & 1 ? bb[3] : bb[0], i & 2 ? bb[4] : bb[1], i & 4 ? bb[5] : bb[2]).applyMatrix4(c.matrixWorld); this.expandByPoint(v); }
    });
    return this;
  }
}
function geoBox(g) {
  const p = g.attributes.position; if (!p || !p.count) return null;
  if (g._bb && g._bbv === g.version) return g._bb;
  const a = p.array, b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
  for (let i = 0; i < p.count * 3; i += 3) { const x = a[i], y = a[i + 1], z = a[i + 2]; if (x < b[0]) b[0] = x; if (y < b[1]) b[1] = y; if (z < b[2]) b[2] = z; if (x > b[3]) b[3] = x; if (y > b[4]) b[4] = y; if (z > b[5]) b[5] = z; }
  g._bb = b; g._bbv = g.version; return b;
}

// ------------------------------------------------ the scene graph
let oid = 1;
const _v1 = new Vector3();
export class Object3D {
  constructor() {
    this.id = oid++; this.name = ''; this.type = 'Object3D'; this.parent = null; this.children = [];
    this.position = new Vector3(); this.rotation = new Euler(); this.scale = new Vector3(1, 1, 1);
    this.matrix = new Matrix4(); this.matrixWorld = new Matrix4(); this.matrixAutoUpdate = true;
    this.visible = true; this.userData = {}; this.renderOrder = 0; this.frustumCulled = true; this.castShadow = false; this.receiveShadow = false;
    this.isObject3D = true; this._q = new Quaternion(); this._k = null;
  }
  get quaternion() { return this._q.setFromEuler(this.rotation); }
  add(...objs) {
    for (const o of objs) { if (o === this || !o) continue; if (o.parent) o.parent.remove(o); o.parent = this; this.children.push(o); }
    return this;
  }
  remove(...objs) {
    for (const o of objs) { const i = this.children.indexOf(o); if (i >= 0) { this.children.splice(i, 1); o.parent = null; } }
    return this;
  }
  removeFromParent() { if (this.parent) this.parent.remove(this); return this; }
  clear() { while (this.children.length) this.remove(this.children[0]); return this; }
  traverse(fn) { fn(this); const c = this.children; for (let i = 0; i < c.length; i++) c[i].traverse(fn); }
  traverseVisible(fn) { if (!this.visible) return; fn(this); const c = this.children; for (let i = 0; i < c.length; i++) c[i].traverseVisible(fn); }
  getObjectByProperty(name, value) { if (this[name] === value) return this; for (const c of this.children) { const o = c.getObjectByProperty(name, value); if (o) return o; } return undefined; }
  getObjectByName(n) { return this.getObjectByProperty('name', n); }
  // only recompose the local matrix when position, rotation or scale changed
  updateMatrix() {
    const p = this.position, r = this.rotation, s = this.scale;
    let k = this._k;
    if (k && k[0] === p.x && k[1] === p.y && k[2] === p.z && k[3] === r.v && k[4] === s.x && k[5] === s.y && k[6] === s.z && k[7] === r._x && k[8] === r._y && k[9] === r._z) return;
    if (!k) k = this._k = new Float64Array(10);
    k[0] = p.x; k[1] = p.y; k[2] = p.z; k[3] = r.v; k[4] = s.x; k[5] = s.y; k[6] = s.z; k[7] = r._x; k[8] = r._y; k[9] = r._z;
    this.matrix.composeEuler(p, r, s);
  }
  updateMatrixWorld() {
    if (this.matrixAutoUpdate) this.updateMatrix();
    if (this.parent) this.matrixWorld.multiplyMatrices(this.parent.matrixWorld, this.matrix); else this.matrixWorld.copy(this.matrix);
    const c = this.children; for (let i = 0; i < c.length; i++) c[i].updateMatrixWorld(true);
  }
  updateWorldMatrix(parents, children) {
    if (parents && this.parent) this.parent.updateWorldMatrix(true, false);
    if (this.matrixAutoUpdate) this.updateMatrix();
    if (this.parent) this.matrixWorld.multiplyMatrices(this.parent.matrixWorld, this.matrix); else this.matrixWorld.copy(this.matrix);
    if (children) { const c = this.children; for (let i = 0; i < c.length; i++) c[i].updateWorldMatrix(false, true); }
  }
  getWorldPosition(v) { this.updateWorldMatrix(true, false); return v.setFromMatrixPosition(this.matrixWorld); }
  getWorldDirection(v) { this.updateWorldMatrix(true, false); const e = this.matrixWorld.elements; return v.set(e[8], e[9], e[10]).normalize(); }
  localToWorld(v) { this.updateWorldMatrix(true, false); return v.applyMatrix4(this.matrixWorld); }
  worldToLocal(v) { this.updateWorldMatrix(true, false); return v.applyMatrix4(new Matrix4().copy(this.matrixWorld).invert()); }
  translateOnAxis(axis, d) { _v1.copy(axis).applyQuaternion(this.quaternion); this.position.addScaledVector(_v1, d); return this; }
  translateX(d) { return this.translateOnAxis(new Vector3(1, 0, 0), d); }
  translateY(d) { return this.translateOnAxis(new Vector3(0, 1, 0), d); }
  translateZ(d) { return this.translateOnAxis(new Vector3(0, 0, 1), d); }
  rotateX(a) { this.rotation.x += a; return this; }
  rotateY(a) { this.rotation.y += a; return this; }
  rotateZ(a) { this.rotation.z += a; return this; }
  lookAt(x, y, z) {
    const t = x && x.isVector3 ? x.clone() : new Vector3(x, y, z);
    this.updateWorldMatrix(true, false);
    const p = new Vector3().setFromMatrixPosition(this.matrixWorld);
    // cameras look down -z; everything else points +z at the target
    const zA = this.isCamera ? p.clone().sub(t) : t.clone().sub(p);
    if (zA.lengthSq() === 0) zA.z = 1;
    zA.normalize();
    const up = new Vector3(0, 1, 0), xA = new Vector3().crossVectors(up, zA);
    if (xA.lengthSq() === 0) { zA.x += 0.0001; zA.normalize(); xA.crossVectors(up, zA); }
    xA.normalize(); const yA = new Vector3().crossVectors(zA, xA);
    const m = new Matrix4(), e = m.elements;
    e[0] = xA.x; e[4] = yA.x; e[8] = zA.x; e[1] = xA.y; e[5] = yA.y; e[9] = zA.y; e[2] = xA.z; e[6] = yA.z; e[10] = zA.z;
    this.rotation.setFromRotationMatrix(m, this.rotation.order);
  }
  clone(recursive = true) {
    const o = new this.constructor();
    o.name = this.name; o.position.copy(this.position); o.rotation.copy(this.rotation); o.scale.copy(this.scale); o.visible = this.visible;
    o.userData = JSON.parse(JSON.stringify(this.userData || {})); o.renderOrder = this.renderOrder;
    if (this.geometry) o.geometry = this.geometry; if (this.material) o.material = this.material;
    if (recursive) for (const c of this.children) o.add(c.clone());
    return o;
  }
}
export class Group extends Object3D { constructor() { super(); this.isGroup = true; this.type = 'Group'; } }
export class Scene extends Object3D { constructor() { super(); this.isScene = true; this.type = 'Scene'; this.background = null; this.fog = null; } }
export class Bone extends Object3D { constructor() { super(); this.isBone = true; this.type = 'Bone'; } }
export class Mesh extends Object3D {
  constructor(geometry = new BufferGeometry(), material = new MeshBasicMaterial()) { super(); this.isMesh = true; this.type = 'Mesh'; this.geometry = geometry; this.material = material; }
  raycast(rc, out) { raycastMesh(this, rc, out); }
}
export class SkinnedMesh extends Mesh {
  constructor(g, m) { super(g, m); this.isSkinnedMesh = true; this.type = 'SkinnedMesh'; this.skeleton = null; this.bindMatrix = new Matrix4(); this.bindMatrixInverse = new Matrix4(); }
  bind(skeleton) { this.updateMatrixWorld(true); this.skeleton = skeleton; skeleton.calculateInverses(); this.bindMatrix.copy(this.matrixWorld); this.bindMatrixInverse.copy(this.matrixWorld).invert(); }
  raycast() {}
}
export class Skeleton {
  constructor(bones = []) { this.bones = bones.slice(); this.boneInverses = []; }
  calculateInverses() { this.boneInverses = this.bones.map((b) => new Matrix4().copy(b.matrixWorld).invert()); }
  dispose() {}
}
export class Points extends Object3D {
  constructor(geometry = new BufferGeometry(), material = new PointsMaterial()) { super(); this.isPoints = true; this.type = 'Points'; this.geometry = geometry; this.material = material; }
  raycast() {}
}
export class Line extends Object3D { constructor(g, m) { super(); this.isLine = true; this.geometry = g; this.material = m; } raycast() {} }
export class Sprite extends Object3D { constructor(m) { super(); this.isSprite = true; this.material = m; } raycast() {} }

export class Camera extends Object3D {
  constructor() { super(); this.isCamera = true; this.matrixWorldInverse = new Matrix4(); this.projectionMatrix = new Matrix4(); this.projectionMatrixInverse = new Matrix4(); }
  updateMatrixWorld(force) { super.updateMatrixWorld(force); this.matrixWorldInverse.copy(this.matrixWorld).invert(); }
  updateWorldMatrix(p, c) { super.updateWorldMatrix(p, c); this.matrixWorldInverse.copy(this.matrixWorld).invert(); }
}
export class PerspectiveCamera extends Camera {
  constructor(fov = 50, aspect = 1, near = 0.1, far = 2000) { super(); this.isPerspectiveCamera = true; this.type = 'PerspectiveCamera'; this.fov = fov; this.aspect = aspect; this.near = near; this.far = far; this.zoom = 1; this.updateProjectionMatrix(); }
  updateProjectionMatrix() {
    const top = this.near * Math.tan(Math.PI / 360 * this.fov) / this.zoom, height = 2 * top, width = this.aspect * height, left = -0.5 * width;
    this.projectionMatrix.makePerspective(left, left + width, top, top - height, this.near, this.far);
    this.projectionMatrixInverse.copy(this.projectionMatrix).invert();
  }
}

// ------------------------------------------------ lights (read by the renderer)
export class Light extends Object3D { constructor(color = 0xffffff, intensity = 1) { super(); this.isLight = true; this.color = new Color(color); this.intensity = intensity; } }
export class AmbientLight extends Light { constructor(c, i) { super(c, i); this.isAmbientLight = true; } }
export class HemisphereLight extends Light { constructor(sky = 0xffffff, ground = 0xffffff, i = 1) { super(sky, i); this.isHemisphereLight = true; this.groundColor = new Color(ground); } }
export class DirectionalLight extends Light { constructor(c, i) { super(c, i); this.isDirectionalLight = true; this.position.set(0, 1, 0); this.target = new Object3D(); } }
export class PointLight extends Light { constructor(c, i = 1, distance = 0, decay = 2) { super(c, i); this.isPointLight = true; this.distance = distance; this.decay = decay; } }
export class SpotLight extends PointLight { constructor(c, i, d, a, p, decay) { super(c, i, d, decay); this.isSpotLight = true; this.target = new Object3D(); } }
export class Fog { constructor(color, near = 1, far = 1000) { this.isFog = true; this.color = new Color(color); this.near = near; this.far = far; } }

// ------------------------------------------------ textures
export class Texture {
  constructor(image = null) {
    this.isTexture = true; this.image = image; this.version = 0; this.repeat = new Vector2(1, 1); this.offset = new Vector2(0, 0);
    this.wrapS = ClampToEdgeWrapping; this.wrapT = ClampToEdgeWrapping; this.colorSpace = NoColorSpace; this.anisotropy = 1;
    this.minFilter = LinearMipmapLinearFilter; this.magFilter = LinearFilter; this.flipY = true; this.userData = {};
  }
  set needsUpdate(v) { if (v) this.version++; }
  clone() { const t = new this.constructor(this.image); t.repeat.copy(this.repeat); t.offset.copy(this.offset); t.wrapS = this.wrapS; t.wrapT = this.wrapT; t.colorSpace = this.colorSpace; t.plain = this.plain; t.radial = this.radial; t.version = this.version; t.src = this; return t; }
  dispose() {}
}
export class CanvasTexture extends Texture { constructor(c) { super(c); this.isCanvasTexture = true; this.version = 1; } }
export class DataTexture extends Texture { constructor(data, width, height) { super({ data, width, height }); this.isDataTexture = true; } }
export class WebGLRenderTarget {
  constructor(width = 1, height = 1) {
    this.isRenderTarget = true; this.width = width; this.height = height;
    this.canvas = typeof document !== 'undefined' ? document.createElement('canvas') : null;
    if (this.canvas) { this.canvas.width = width; this.canvas.height = height; }
    this.texture = new Texture(this.canvas);
  }
  setSize(w, h) { this.width = w; this.height = h; if (this.canvas) { this.canvas.width = w; this.canvas.height = h; } }
  dispose() {}
}

// ------------------------------------------------ materials
let mid = 1;
export class Material {
  constructor(p) {
    this.isMaterial = true; this.id = mid++; this.color = new Color(0xffffff); this.emissive = null; this.map = null;
    this.opacity = 1; this.transparent = false; this.side = FrontSide; this.vertexColors = false; this.blending = NormalBlending;
    this.visible = true; this.depthWrite = true; this.depthTest = true; this.alphaTest = 0; this.fog = true; this.version = 0; this.userData = {};
    this.lit = true;
    if (p) this.setValues(p);
  }
  setValues(p) {
    for (const k in p) {
      const v = p[k]; if (v === undefined) continue;
      if (k === 'color' || k === 'emissive' || k === 'specular') { if (this[k] && this[k].isColor) this[k].set(v); else this[k] = new Color(v); } else this[k] = v;
    }
  }
  set needsUpdate(v) { if (v) this.version++; }
  clone() { const m = new this.constructor(); for (const k in this) { const v = this[k]; if (k === 'id') continue; m[k] = v && v.isColor ? v.clone() : v; } return m; }
  dispose() {}
}
export class MeshToonMaterial extends Material { constructor(p) { super(); this.isMeshToonMaterial = true; this.type = 'MeshToonMaterial'; this.gradientMap = null; if (p) this.setValues(p); } }
export class MeshLambertMaterial extends Material { constructor(p) { super(); this.isMeshLambertMaterial = true; if (p) this.setValues(p); } }
export class MeshStandardMaterial extends Material { constructor(p) { super(); this.isMeshStandardMaterial = true; if (p) this.setValues(p); } }
export class MeshPhongMaterial extends Material { constructor(p) { super(); this.isMeshPhongMaterial = true; if (p) this.setValues(p); } }
export class MeshBasicMaterial extends Material { constructor(p) { super(); this.isMeshBasicMaterial = true; this.type = 'MeshBasicMaterial'; this.lit = false; if (p) this.setValues(p); } }
export class PointsMaterial extends Material { constructor(p) { super(); this.isPointsMaterial = true; this.lit = false; this.size = 1; this.sizeAttenuation = true; if (p) this.setValues(p); } }
export class ShaderMaterial extends Material { constructor(p) { super(); this.isShaderMaterial = true; this.lit = false; this.uniforms = {}; if (p) this.setValues(p); } }
export class LineBasicMaterial extends Material { constructor(p) { super(); this.lit = false; if (p) this.setValues(p); } }
export class SpriteMaterial extends Material { constructor(p) { super(); this.lit = false; if (p) this.setValues(p); } }

// ------------------------------------------------ geometry
// Positions in an attribute, as in three. Faces are polygons (arrays of vertex indices, counter-clockwise
// seen from outside), which is cheaper to draw than triangles. No faces means: every three vertices make one.
export class BufferAttribute {
  constructor(array, itemSize, normalized = false) { this.isBufferAttribute = true; this.array = array; this.itemSize = itemSize; this.count = array ? array.length / itemSize : 0; this.normalized = normalized; this.version = 0; }
  set needsUpdate(v) { if (v) this.version++; }
  getX(i) { return this.array[i * this.itemSize]; } getY(i) { return this.array[i * this.itemSize + 1]; } getZ(i) { return this.array[i * this.itemSize + 2]; } getW(i) { return this.array[i * this.itemSize + 3]; }
  setX(i, v) { this.array[i * this.itemSize] = v; return this; } setY(i, v) { this.array[i * this.itemSize + 1] = v; return this; } setZ(i, v) { this.array[i * this.itemSize + 2] = v; return this; }
  setXY(i, x, y) { const k = i * this.itemSize; this.array[k] = x; this.array[k + 1] = y; return this; }
  setXYZ(i, x, y, z) { const k = i * this.itemSize; this.array[k] = x; this.array[k + 1] = y; this.array[k + 2] = z; return this; }
  clone() { return new BufferAttribute(this.array.slice(), this.itemSize, this.normalized); }
  copy(a) { this.array = a.array.slice(); this.itemSize = a.itemSize; this.count = a.count; return this; }
  setUsage() { return this; }
}
export class Float32BufferAttribute extends BufferAttribute { constructor(a, s, n) { super(new Float32Array(a), s, n); } }
export class Uint16BufferAttribute extends BufferAttribute { constructor(a, s, n) { super(new Uint16Array(a), s, n); } }
export class Uint32BufferAttribute extends BufferAttribute { constructor(a, s, n) { super(new Uint32Array(a), s, n); } }
export class InterleavedBufferAttribute extends BufferAttribute {}

let gid = 1;
export class BufferGeometry {
  constructor() { this.isBufferGeometry = true; this.id = gid++; this.attributes = {}; this.index = null; this.faces = null; this.drawRange = { start: 0, count: Infinity }; this.groups = []; this.boundingSphere = null; this.boundingBox = null; this.userData = {}; this.version = 0; this.type = 'BufferGeometry'; }
  setAttribute(n, a) { this.attributes[n] = a; this.version++; return this; }
  getAttribute(n) { return this.attributes[n]; }
  deleteAttribute(n) { delete this.attributes[n]; this.version++; return this; }
  hasAttribute(n) { return this.attributes[n] !== undefined; }
  setIndex(i) { this.index = Array.isArray(i) ? new BufferAttribute(new Uint32Array(i), 1) : i; this.version++; return this; }
  getIndex() { return this.index; }
  setDrawRange(start, count) { this.drawRange.start = start; this.drawRange.count = count; }
  addGroup() {} clearGroups() {}
  toNonIndexed() { return this.clone(); }
  clone() {
    const g = new BufferGeometry();
    for (const k in this.attributes) g.attributes[k] = this.attributes[k].clone();
    g.faces = this.faces; g.index = this.index; g.userData = this.userData;
    if (!g.faces && this.index) { const ix = this.index.array, f = []; for (let i = 0; i + 2 < ix.length; i += 3) f.push([ix[i], ix[i + 1], ix[i + 2]]); g.faces = f; g.index = null; }
    return g;
  }
  copy(g) { const c = g.clone(); this.attributes = c.attributes; this.faces = c.faces; this.index = c.index; this.version++; return this; }
  applyMatrix4(m) {
    const p = this.attributes.position; if (!p) return this;
    const a = p.array, e = m.elements;
    for (let i = 0; i < a.length; i += 3) {
      const x = a[i], y = a[i + 1], z = a[i + 2];
      a[i] = e[0] * x + e[4] * y + e[8] * z + e[12]; a[i + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; a[i + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
    }
    // a mirroring transform turns every face inside out: wind them back
    if (m.determinant() < 0 && this.faces) this.faces = this.faces.map((f) => f.slice().reverse());
    this.version++; this.boundingSphere = null; return this;
  }
  translate(x, y, z) { return this.applyMatrix4(new Matrix4().makeTranslation(x, y, z)); }
  scale(x, y, z) { return this.applyMatrix4(new Matrix4().makeScale(x, y, z)); }
  rotateX(a) { return this.applyMatrix4(new Matrix4().makeRotationX(a)); }
  rotateY(a) { return this.applyMatrix4(new Matrix4().makeRotationY(a)); }
  rotateZ(a) { return this.applyMatrix4(new Matrix4().makeRotationZ(a)); }
  center() { const b = geoBox(this); if (b) this.translate(-(b[0] + b[3]) / 2, -(b[1] + b[4]) / 2, -(b[2] + b[5]) / 2); return this; }
  computeVertexNormals() {} computeBoundingBox() { const b = geoBox(this); this.boundingBox = b ? new Box3(new Vector3(b[0], b[1], b[2]), new Vector3(b[3], b[4], b[5])) : new Box3(); }
  computeBoundingSphere() { const b = geoBox(this); if (!b) { this.boundingSphere = new Sphere(new Vector3(), 0); return; } const c = new Vector3((b[0] + b[3]) / 2, (b[1] + b[4]) / 2, (b[2] + b[5]) / 2); let r = 0; const a = this.attributes.position.array; for (let i = 0; i < a.length; i += 3) { const dx = a[i] - c.x, dy = a[i + 1] - c.y, dz = a[i + 2] - c.z, d = dx * dx + dy * dy + dz * dz; if (d > r) r = d; } this.boundingSphere = new Sphere(c, Math.sqrt(r)); }
  setFromPoints(pts) { const a = new Float32Array(pts.length * 3); pts.forEach((p, i) => { a[i * 3] = p.x; a[i * 3 + 1] = p.y; a[i * 3 + 2] = p.z || 0; }); return this.setAttribute('position', new BufferAttribute(a, 3)); }
  dispose() {}
}

// How much detail curved shapes get. Small things get very little: on a console without a GPU, every face counts.
export const DETAIL = { k: 1 };
const lodSeg = (seg, r, lo, hi) => {
  const k = DETAIL.k, want = r >= 0.5 ? hi : r >= 0.15 ? hi - 2 : r >= 0.05 ? lo + 1 : lo;
  return Math.max(3, Math.min(seg, Math.round(want * k)));
};

// build a geometry from positions, uvs and polygons
function makeGeo(pos, uv, faces, type) {
  const g = new BufferGeometry(); g.type = type;
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  if (uv) g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
  g.faces = faces; return g;
}
export class BoxGeometry extends BufferGeometry {
  constructor(w = 1, h = 1, d = 1) {
    super(); this.type = 'BoxGeometry'; this.parameters = { width: w, height: h, depth: d };
    const x = w / 2, y = h / 2, z = d / 2, pos = [], uv = [], faces = [];
    // each face: four corners, counter-clockwise seen from outside, with its own uvs
    const quad = (a, b, c, e) => { const n = pos.length / 3; pos.push(...a, ...b, ...c, ...e); uv.push(0, 0, 1, 0, 1, 1, 0, 1); faces.push([n, n + 1, n + 2, n + 3]); };
    quad([x, -y, z], [x, -y, -z], [x, y, -z], [x, y, z]); // +x
    quad([-x, -y, -z], [-x, -y, z], [-x, y, z], [-x, y, -z]); // -x
    quad([-x, y, z], [x, y, z], [x, y, -z], [-x, y, -z]); // +y
    quad([-x, -y, -z], [x, -y, -z], [x, -y, z], [-x, -y, z]); // -y
    quad([-x, -y, z], [x, -y, z], [x, y, z], [-x, y, z]); // +z
    quad([x, -y, -z], [-x, -y, -z], [-x, y, -z], [x, y, -z]); // -z
    this.attributes.position = new BufferAttribute(new Float32Array(pos), 3); this.attributes.uv = new BufferAttribute(new Float32Array(uv), 2); this.faces = faces;
  }
}
export class PlaneGeometry extends BufferGeometry {
  constructor(w = 1, h = 1) {
    super(); this.type = 'PlaneGeometry'; this.parameters = { width: w, height: h };
    const x = w / 2, y = h / 2;
    this.attributes.position = new BufferAttribute(new Float32Array([-x, -y, 0, x, -y, 0, x, y, 0, -x, y, 0]), 3);
    this.attributes.uv = new BufferAttribute(new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), 2);
    this.faces = [[0, 1, 2, 3]];
  }
}
export class CircleGeometry extends BufferGeometry {
  constructor(r = 1, seg = 32, ts = 0, tl = Math.PI * 2) {
    super(); this.type = 'CircleGeometry';
    const n = Math.max(3, Math.min(seg, r >= 0.5 ? 14 : r >= 0.1 ? 10 : 7)), full = tl >= Math.PI * 2 - 1e-6, pos = [], uv = [], ring = [];
    if (!full) { pos.push(0, 0, 0); uv.push(0.5, 0.5); ring.push(0); }
    const m = full ? n : n + 1;
    for (let i = 0; i < m; i++) { const a = ts + i / n * tl, x = Math.cos(a) * r, y = Math.sin(a) * r; ring.push(pos.length / 3); pos.push(x, y, 0); uv.push((x / r + 1) / 2, (y / r + 1) / 2); }
    this.attributes.position = new BufferAttribute(new Float32Array(pos), 3); this.attributes.uv = new BufferAttribute(new Float32Array(uv), 2);
    this.faces = [ring];
  }
}
export class SphereGeometry extends BufferGeometry {
  constructor(r = 1, ws = 32, hs = 16, ps = 0, pl = Math.PI * 2, ts = 0, tl = Math.PI) {
    super(); this.type = 'SphereGeometry';
    ws = lodSeg(ws, r, 4, 8); hs = Math.max(2, lodSeg(hs, r, 2, 6));
    // partial spheres keep a share of the segments
    ws = Math.max(3, Math.round(ws * Math.min(1, pl / (Math.PI * 2)) + (pl < Math.PI * 2 ? 1 : 0)));
    hs = Math.max(1, Math.round(hs * Math.min(1, tl / Math.PI) + (tl < Math.PI ? 0.5 : 0)));
    const te = Math.min(ts + tl, Math.PI), pos = [], uv = [], grid = [];
    for (let iy = 0; iy <= hs; iy++) {
      const row = [], v = iy / hs;
      for (let ix = 0; ix <= ws; ix++) {
        const u = ix / ws, th = ts + v * tl, ph = ps + u * pl;
        row.push(pos.length / 3); pos.push(-r * Math.cos(ph) * Math.sin(th), r * Math.cos(th), r * Math.sin(ph) * Math.sin(th)); uv.push(u, 1 - v);
      }
      grid.push(row);
    }
    const faces = [];
    for (let iy = 0; iy < hs; iy++) for (let ix = 0; ix < ws; ix++) {
      const a = grid[iy][ix + 1], b = grid[iy][ix], c = grid[iy + 1][ix], d = grid[iy + 1][ix + 1];
      if (iy === 0 && ts === 0) faces.push([b, c, d]);
      else if (iy === hs - 1 && te >= Math.PI - 1e-6) faces.push([a, b, c]);
      else faces.push([a, b, c, d]);
    }
    this.attributes.position = new BufferAttribute(new Float32Array(pos), 3); this.attributes.uv = new BufferAttribute(new Float32Array(uv), 2); this.faces = faces;
  }
}
export class CylinderGeometry extends BufferGeometry {
  constructor(rt = 1, rb = 1, h = 1, rs = 32, hsg = 1, open = false, ts = 0, tl = Math.PI * 2) {
    super(); this.type = 'CylinderGeometry';
    rs = lodSeg(rs, Math.max(rt, rb), 4, 10);
    const full = tl >= Math.PI * 2 - 1e-6;
    if (!full) rs = Math.max(2, Math.round(rs * tl / (Math.PI * 2)) + 1);
    const hh = h / 2, pos = [], uv = [], faces = [], top = [], bot = [];
    for (let x = 0; x <= rs; x++) {
      const u = x / rs, th = u * tl + ts, s = Math.sin(th), c = Math.cos(th);
      top.push(pos.length / 3); pos.push(rt * s, hh, rt * c); uv.push(u, 1);
      bot.push(pos.length / 3); pos.push(rb * s, -hh, rb * c); uv.push(u, 0);
    }
    for (let x = 0; x < rs; x++) {
      if (rt === 0) faces.push([top[x], bot[x], bot[x + 1]]);
      else if (rb === 0) faces.push([top[x], bot[x], top[x + 1]]);
      else faces.push([top[x], bot[x], bot[x + 1], top[x + 1]]);
    }
    if (!open) {
      const capT = [], capB = [];
      if (rt > 0) { for (let x = 0; x < (full ? rs : rs + 1); x++) capT.push(top[x]); if (!full) { capT.push(pos.length / 3); pos.push(0, hh, 0); uv.push(0.5, 0.5); } faces.push(capT); }
      if (rb > 0) { for (let x = (full ? rs : rs + 1) - 1; x >= 0; x--) capB.push(bot[x]); if (!full) { capB.unshift(pos.length / 3); pos.push(0, -hh, 0); uv.push(0.5, 0.5); } faces.push(capB); }
    }
    this.attributes.position = new BufferAttribute(new Float32Array(pos), 3); this.attributes.uv = new BufferAttribute(new Float32Array(uv), 2); this.faces = faces;
  }
}
export class ConeGeometry extends CylinderGeometry { constructor(r = 1, h = 1, rs = 32, hs = 1, open = false, ts = 0, tl = Math.PI * 2) { super(0, r, h, rs, hs, open, ts, tl); this.type = 'ConeGeometry'; } }
export class TorusGeometry extends BufferGeometry {
  constructor(R = 1, tube = 0.4, radial = 12, tubular = 48, arc = Math.PI * 2) {
    super(); this.type = 'TorusGeometry';
    radial = Math.max(3, Math.min(radial, tube >= 0.05 ? 5 : tube >= 0.015 ? 4 : 3));
    tubular = Math.max(3, Math.min(tubular, Math.round((R >= 0.3 ? 12 : R >= 0.1 ? 10 : 7) * DETAIL.k * Math.max(0.35, arc / (Math.PI * 2)))));
    const pos = [], uv = [], faces = [];
    for (let j = 0; j <= radial; j++) for (let i = 0; i <= tubular; i++) {
      const u = i / tubular * arc, v = j / radial * Math.PI * 2;
      pos.push((R + tube * Math.cos(v)) * Math.cos(u), (R + tube * Math.cos(v)) * Math.sin(u), tube * Math.sin(v)); uv.push(i / tubular, j / radial);
    }
    for (let j = 1; j <= radial; j++) for (let i = 1; i <= tubular; i++) {
      const a = (tubular + 1) * j + i - 1, b = (tubular + 1) * (j - 1) + i - 1, c = (tubular + 1) * (j - 1) + i, d = (tubular + 1) * j + i;
      faces.push([a, b, c, d]);
    }
    this.attributes.position = new BufferAttribute(new Float32Array(pos), 3); this.attributes.uv = new BufferAttribute(new Float32Array(uv), 2); this.faces = faces;
  }
}
// a solid of revolution round y from a profile of [radius, y] points, bottom to top
function lathe(profile, seg) {
  const pos = [], faces = [], rings = [];
  for (const [r, y] of profile) {
    const ring = [];
    if (r < 1e-6) { ring.push(pos.length / 3); pos.push(0, y, 0); } else for (let i = 0; i < seg; i++) { const a = i / seg * Math.PI * 2; ring.push(pos.length / 3); pos.push(Math.sin(a) * r, y, Math.cos(a) * r); }
    rings.push(ring);
  }
  for (let k = 0; k < rings.length - 1; k++) {
    const A = rings[k], B = rings[k + 1];
    for (let i = 0; i < seg; i++) {
      const i2 = (i + 1) % seg;
      if (A.length === 1) faces.push([A[0], B[i2], B[i]]);
      else if (B.length === 1) faces.push([A[i], A[i2], B[0]]);
      else faces.push([A[i], A[i2], B[i2], B[i]]);
    }
  }
  return { pos, faces };
}
export class CapsuleGeometry extends BufferGeometry {
  constructor(r = 1, l = 1, cs = 4, rs = 8) {
    super(); this.type = 'CapsuleGeometry';
    cs = Math.max(1, Math.min(cs, r >= 0.1 ? 2 : 1)); rs = lodSeg(rs, r, 4, 8);
    const prof = [], hl = l / 2;
    for (let i = 0; i <= cs; i++) { const a = -Math.PI / 2 + i / cs * Math.PI / 2; prof.push([Math.cos(a) * r, -hl + Math.sin(a) * r]); }
    for (let i = 0; i <= cs; i++) { const a = i / cs * Math.PI / 2; prof.push([Math.cos(a) * r, hl + Math.sin(a) * r]); }
    const { pos, faces } = lathe(prof, rs);
    this.attributes.position = new BufferAttribute(new Float32Array(pos), 3); this.faces = faces;
  }
}
export class LatheGeometry extends BufferGeometry {
  constructor(points = [], segments = 12) { super(); const { pos, faces } = lathe(points.map((p) => [p.x, p.y]), Math.min(segments, 10)); this.attributes.position = new BufferAttribute(new Float32Array(pos), 3); this.faces = faces; }
}
export class TubeGeometry extends BufferGeometry {
  constructor(path, tubular = 64, radius = 1, radial = 8) {
    super(); this.type = 'TubeGeometry';
    tubular = Math.min(tubular, 7); radial = Math.max(3, Math.min(radial, 4));
    const pos = [], faces = [], P = [], up = new Vector3(0, 1, 0);
    for (let i = 0; i <= tubular; i++) P.push(path.getPoint(i / tubular));
    for (let i = 0; i <= tubular; i++) {
      const T = P[Math.min(tubular, i + 1)].clone().sub(P[Math.max(0, i - 1)]).normalize();
      let N = new Vector3().crossVectors(T, up); if (N.lengthSq() < 1e-6) N.set(1, 0, 0); N.normalize();
      const B = new Vector3().crossVectors(T, N).normalize();
      for (let j = 0; j < radial; j++) { const v = j / radial * Math.PI * 2, c = Math.cos(v), s = Math.sin(v); pos.push(P[i].x + radius * (c * N.x + s * B.x), P[i].y + radius * (c * N.y + s * B.y), P[i].z + radius * (c * N.z + s * B.z)); }
    }
    for (let i = 0; i < tubular; i++) for (let j = 0; j < radial; j++) {
      const j2 = (j + 1) % radial, a = i * radial + j, b = i * radial + j2, c = (i + 1) * radial + j2, d = (i + 1) * radial + j;
      faces.push([a, d, c, b]);
    }
    this.attributes.position = new BufferAttribute(new Float32Array(pos), 3); this.faces = faces;
    orientOutward(this, (k) => { const i = Math.floor(k / radial), p = P[Math.min(tubular, i)], q = P[Math.min(tubular, i + 1)]; return [(p.x + q.x) / 2, (p.y + q.y) / 2, (p.z + q.z) / 2]; });
  }
}
// turn any face whose normal points at its axis the right way out
function orientOutward(g, centerOf) {
  const a = g.attributes.position.array;
  g.faces = g.faces.map((f, k) => {
    const i0 = f[0] * 3, i1 = f[1] * 3, i2 = f[2] * 3;
    const ux = a[i1] - a[i0], uy = a[i1 + 1] - a[i0 + 1], uz = a[i1 + 2] - a[i0 + 2], vx = a[i2] - a[i0], vy = a[i2 + 1] - a[i0 + 1], vz = a[i2 + 2] - a[i0 + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, c = centerOf(k);
    let cx = 0, cy = 0, cz = 0; for (const i of f) { cx += a[i * 3]; cy += a[i * 3 + 1]; cz += a[i * 3 + 2]; }
    cx /= f.length; cy /= f.length; cz /= f.length;
    return nx * (cx - c[0]) + ny * (cy - c[1]) + nz * (cz - c[2]) < 0 ? f.slice().reverse() : f;
  });
}
export class Curve { getPoint() { return new Vector3(); } getPointAt(u) { return this.getPoint(u); } getPoints(n = 5) { const o = []; for (let i = 0; i <= n; i++) o.push(this.getPoint(i / n)); return o; } }
export class CatmullRomCurve3 extends Curve {
  constructor(points = [], closed = false) { super(); this.points = points; this.closed = closed; }
  getPoint(t, target = new Vector3()) {
    const P = this.points, l = P.length, p = (l - 1) * t, i = Math.min(l - 2, Math.floor(p)), w = p - i;
    const p0 = P[Math.max(0, i - 1)], p1 = P[i], p2 = P[i + 1], p3 = P[Math.min(l - 1, i + 2)];
    const cr = (a, b, c, d) => { const v0 = (c - a) * 0.5, v1 = (d - b) * 0.5, t2 = w * w, t3 = w * t2; return (2 * b - 2 * c + v0 + v1) * t3 + (-3 * b + 3 * c - 2 * v0 - v1) * t2 + v0 * w + b; };
    return target.set(cr(p0.x, p1.x, p2.x, p3.x), cr(p0.y, p1.y, p2.y, p3.y), cr(p0.z, p1.z, p2.z, p3.z));
  }
}

// ------------------------------------------------ picking things with a ray
export class Ray {
  constructor(origin = new Vector3(), direction = new Vector3(0, 0, -1)) { this.origin = origin; this.direction = direction; }
  at(t, v) { return v.copy(this.direction).multiplyScalar(t).add(this.origin); }
}
export class Raycaster {
  constructor(origin, direction, near = 0, far = Infinity) { this.ray = new Ray(origin ? origin.clone() : new Vector3(), direction ? direction.clone() : new Vector3(0, 0, -1)); this.near = near; this.far = far; this.params = { Points: { threshold: 1 } }; }
  set(o, d) { this.ray.origin.copy(o); this.ray.direction.copy(d); }
  setFromCamera(ndc, cam) {
    cam.updateMatrixWorld();
    this.ray.origin.setFromMatrixPosition(cam.matrixWorld);
    this.ray.direction.set(ndc.x, ndc.y, 0.5).unproject(cam).sub(this.ray.origin).normalize();
  }
  intersectObject(o, recursive = true, out = []) { hitTree(o, this, recursive, out); out.sort((a, b) => a.distance - b.distance); return out; }
  intersectObjects(list, recursive = true, out = []) { for (const o of list) hitTree(o, this, recursive, out); out.sort((a, b) => a.distance - b.distance); return out; }
}
function hitTree(o, rc, recursive, out) {
  if (o.visible === false) return;
  if (o.raycast) o.raycast(rc, out);
  if (recursive) for (const c of o.children) hitTree(c, rc, true, out);
}
const _inv = new Matrix4(), _lo = new Vector3(), _ld = new Vector3(), _hp = new Vector3();
function raycastMesh(mesh, rc, out) {
  const g = mesh.geometry, P = g && g.attributes.position; if (!P || !P.count) return;
  if (!g.boundingSphere) g.computeBoundingSphere();
  mesh.updateWorldMatrix(true, false);
  const bs = g.boundingSphere, sc = mesh.matrixWorld.getMaxScaleOnAxis();
  const c = _v1.copy(bs.center).applyMatrix4(mesh.matrixWorld), r = bs.radius * sc, o = rc.ray.origin, d = rc.ray.direction;
  const ox = c.x - o.x, oy = c.y - o.y, oz = c.z - o.z, t = ox * d.x + oy * d.y + oz * d.z, d2 = ox * ox + oy * oy + oz * oz - t * t;
  if (d2 > r * r || t + r < 0 || t - r > rc.far) return;
  _inv.copy(mesh.matrixWorld).invert();
  _lo.copy(o).applyMatrix4(_inv); _ld.copy(o).add(d).applyMatrix4(_inv).sub(_lo);
  const a = P.array, faces = g.faces;
  const n = faces ? faces.length : Math.floor(P.count / 3);
  let best = Infinity;
  for (let k = 0; k < n; k++) {
    const f = faces ? faces[k] : [k * 3, k * 3 + 1, k * 3 + 2];
    for (let j = 1; j + 1 < f.length; j++) {
      const t2 = rayTri(_lo, _ld, a, f[0] * 3, f[j] * 3, f[j + 1] * 3);
      if (t2 > 0 && t2 < best) best = t2;
    }
  }
  if (best === Infinity) return;
  _hp.copy(_ld).multiplyScalar(best).add(_lo).applyMatrix4(mesh.matrixWorld);
  const dist = _hp.distanceTo(o);
  if (dist < rc.near || dist > rc.far) return;
  out.push({ distance: dist, point: _hp.clone(), object: mesh });
}
function rayTri(o, d, a, i0, i1, i2) {
  const e1x = a[i1] - a[i0], e1y = a[i1 + 1] - a[i0 + 1], e1z = a[i1 + 2] - a[i0 + 2], e2x = a[i2] - a[i0], e2y = a[i2 + 1] - a[i0 + 1], e2z = a[i2 + 2] - a[i0 + 2];
  const px = d.y * e2z - d.z * e2y, py = d.z * e2x - d.x * e2z, pz = d.x * e2y - d.y * e2x, det = e1x * px + e1y * py + e1z * pz;
  if (Math.abs(det) < 1e-12) return -1;
  const inv = 1 / det, tx = o.x - a[i0], ty = o.y - a[i0 + 1], tz = o.z - a[i0 + 2], u = (tx * px + ty * py + tz * pz) * inv;
  if (u < 0 || u > 1) return -1;
  const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x, v = (d.x * qx + d.y * qy + d.z * qz) * inv;
  if (v < 0 || u + v > 1) return -1;
  return (e2x * qx + e2y * qy + e2z * qz) * inv;
}

// ------------------------------------------------ the renderer: named as three's, so the game needn't know
export class WebGLRenderer extends CanvasRenderer {}
export const ColorManagement = { enabled: true };
export class Clock { constructor() { this.t = Date.now(); } getDelta() { const n = Date.now(), d = (n - this.t) / 1000; this.t = n; return d; } }
