// Mixamo sometimes finds a single finger per hand (the « motifs » outfit): the hand then moves like a
// mitten. This gives it the five fingers of a well rigged outfit whose hands have the same shape.
// Both hands are compared in the bind pose: the reference hand is laid on the new one (rigid + scale,
// then finger by finger), and its finger bones and weights are copied.
import * as THREE from "three";

const FINGERS = ["Thumb", "Index", "Middle", "Ring", "Pinky"];
const short = (b) => b.name.replace(/^mixamorig:?/, "");

/** The points of one hand in the bind pose, with the weights of the hand and finger bones. */
function readHand(mesh, side) {
  const { position, normal, skinIndex, skinWeight } = mesh.geometry.attributes;
  const inHand = mesh.skeleton.bones.map((b) => short(b).startsWith(`${side}Hand`));
  const points = new Map(), p = new THREE.Vector3(), n = new THREE.Vector3();
  for (let i = 0; i < position.count; i++) {
    const w = new Map();
    let total = 0;
    for (let j = 0; j < 4; j++) {
      const b = skinIndex.getComponent(i, j), x = skinWeight.getComponent(i, j);
      if (x && inHand[b]) { w.set(short(mesh.skeleton.bones[b]), (w.get(short(mesh.skeleton.bones[b])) ?? 0) + x); total += x; }
    }
    if (total < 0.02) continue;
    p.fromBufferAttribute(position, i).applyMatrix4(mesh.bindMatrix);
    n.fromBufferAttribute(normal, i).transformDirection(mesh.bindMatrix);
    // the same point is stored several times along the texture seams: one entry, or the skin would split
    const key = p.toArray().map((v) => v.toPrecision(6)).join();
    const at = points.get(key);
    if (at) { at.n.add(n); at.ids.push(i); } else points.set(key, { p: p.clone(), n: n.clone(), w, total, ids: [i] });
  }
  const list = [...points.values()];
  for (const q of list) q.n.normalize();
  return list;
}

/** Nearest points of `list` facing the same way, closest first. */
function nearest(list, p, n, count) {
  const best = [];
  for (const q of list) {
    const d = q.p.distanceTo(p) * (2 - q.n.dot(n));
    if (best.length < count || d < best[best.length - 1].d) {
      best.push({ q, d });
      best.sort((a, b) => a.d - b.d);
      if (best.length > count) best.pop();
    }
  }
  return best;
}

/** Best rotation + translation (+ scale) sending points a[i] onto b[i] (Horn's quaternion, power iteration). */
function fit(a, b, scaled) {
  const ca = new THREE.Vector3(), cb = new THREE.Vector3();
  for (const v of a) ca.addScaledVector(v, 1 / a.length);
  for (const v of b) cb.addScaledVector(v, 1 / b.length);
  const s = Array.from({ length: 3 }, () => [0, 0, 0]);
  let va = 0, vb = 0;
  a.forEach((v, i) => {
    const x = v.clone().sub(ca).toArray(), y = b[i].clone().sub(cb).toArray();
    for (let r = 0; r < 3; r++) { va += x[r] ** 2; vb += y[r] ** 2; for (let c = 0; c < 3; c++) s[r][c] += x[r] * y[c]; }
  });
  const [[xx, xy, xz], [yx, yy, yz], [zx, zy, zz]] = s;
  const m = [
    [xx + yy + zz, yz - zy, zx - xz, xy - yx],
    [yz - zy, xx - yy - zz, xy + yx, zx + xz],
    [zx - xz, xy + yx, yy - xx - zz, yz + zy],
    [xy - yx, zx + xz, yz + zy, zz - xx - yy],
  ];
  const shift = Math.sqrt(va * vb) * 2;
  let q = [1, 0.01, 0.01, 0.01];
  for (let k = 0; k < 400; k++) {
    const r = m.map((row, i) => row.reduce((t, v, j) => t + v * q[j], shift * q[i])), l = Math.hypot(...r);
    q = r.map((v) => v / l);
  }
  const rot = new THREE.Quaternion(q[1], q[2], q[3], q[0]), k = scaled ? Math.sqrt(vb / va) : 1;
  const t = cb.clone().sub(ca.clone().multiplyScalar(k).applyQuaternion(rot));
  return new THREE.Matrix4().compose(t, rot, new THREE.Vector3(k, k, k));
}

/** Moves `pts` onto `target` step by step, keeping the closest 80 % of the pairs. */
function align(pts, target, steps, scaled) {
  const all = new THREE.Matrix4();
  let err = 0;
  for (let k = 0; k < steps; k++) {
    let pairs = pts.map((q) => ({ a: q.p, ...nearest(target, q.p, q.n, 1)[0] }));
    pairs.sort((x, y) => x.d - y.d);
    pairs = pairs.slice(0, Math.ceil(pairs.length * 0.8));
    err = pairs.reduce((t, x) => t + x.a.distanceTo(x.q.p), 0) / pairs.length;
    const m = fit(pairs.map((x) => x.a), pairs.map((x) => x.q.p), scaled);
    for (const q of pts) { q.p.applyMatrix4(m); q.n.transformDirection(m); }
    all.premultiply(m);
  }
  return { m: all, err };
}

const bindOf = (mesh, name) => {
  const i = mesh.skeleton.bones.findIndex((b) => short(b) === name);
  return i < 0 ? null : mesh.skeleton.boneInverses[i].clone().invert();
};
const rigid = (m) => { // the same place and direction, without the scale
  const p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3();
  m.decompose(p, q, s);
  return { p, q, s };
};

/** A finger is nearly a cylinder: the fit may spin it around itself. Takes that spin out of `m` and redoes the move. */
function noSpin(m, axis, before, pts) {
  const { q } = rigid(m);
  const along = axis.dot(new THREE.Vector3(q.x, q.y, q.z));
  const spin = new THREE.Quaternion(axis.x * along, axis.y * along, axis.z * along, q.w).normalize();
  const turn = q.clone().multiply(spin.invert());
  const swing = THREE.MathUtils.radToDeg(turn.angleTo(new THREE.Quaternion()));
  if (swing > 12) turn.identity(); // it slid onto the next finger: the whole hand's fit is better
  const from = new THREE.Vector3(), to = new THREE.Vector3();
  before.forEach((b, i) => { from.addScaledVector(b.p, 1 / pts.length); to.addScaledVector(pts[i].p, 1 / pts.length); });
  if (swing > 12) to.copy(from);
  m.compose(to.sub(from.applyQuaternion(turn)), turn, new THREE.Vector3(1, 1, 1));
  pts.forEach((p, i) => { p.p.copy(before[i].p).applyMatrix4(m); p.n.copy(before[i].n).transformDirection(m); });
  return swing;
}

export function graftHands(mesh, ref) {
  const { bones, boneInverses } = mesh.skeleton;
  for (const side of ["Left", "Right"]) {
    const target = readHand(mesh, side), source = readHand(ref, side).filter((q) => q.total > 0.5);
    const hand = bones.find((b) => short(b) === `${side}Hand`), handBind = bindOf(mesh, `${side}Hand`);
    // start: hand bone on hand bone
    const a = rigid(bindOf(ref, `${side}Hand`)), b = rigid(handBind);
    const size = (m) => rigid(bindOf(m, `${side}ForeArm`)).p.distanceTo(rigid(bindOf(m, `${side}Hand`)).p);
    const k = size(mesh) / size(ref);
    const start = new THREE.Matrix4().compose(b.p, b.q, new THREE.Vector3(k, k, k)).multiply(new THREE.Matrix4().compose(a.p, a.q, new THREE.Vector3(1, 1, 1)).invert());
    for (const q of source) { q.p.applyMatrix4(start); q.n.transformDirection(start); }
    const solid = target.filter((q) => q.total > 0.5);
    const whole = align(source, solid, 40, true);
    const toNew = whole.m.clone().multiply(start);
    const errs = [];
    const prefix = hand.name.slice(0, -`${side}Hand`.length);
    for (const f of FINGERS) {
      const of = `${side}Hand${f}`;
      const mine = source.filter((q) => [...q.w].reduce((t, [n, w]) => t + (n.startsWith(of) ? w : 0), 0) > 0.5);
      const before = mine.map((q) => ({ p: q.p.clone(), n: q.n.clone() }));
      const axis = rigid(toNew.clone().multiply(bindOf(ref, `${of}3`))).p.sub(rigid(toNew.clone().multiply(bindOf(ref, `${of}1`))).p).normalize();
      const one = align(mine, solid, 15, false);
      const swing = noSpin(one.m, axis, before, mine);
      errs.push(`${f} ${((one.err / size(mesh)) * 100).toFixed(1)}% ${swing.toFixed(0)}°`);
      const m = one.m.multiply(toNew);
      let parent = hand, parentBind = handBind;
      for (let j = 1; j <= 4; j++) {
        const refBind = bindOf(ref, of + j);
        if (!refBind) break;
        const at = rigid(m.clone().multiply(refBind));
        const bind = new THREE.Matrix4().compose(at.p, at.q, b.s); // same scale as the hand bone
        let bone = bones.find((x) => short(x) === of + j);
        if (!bone) {
          bone = new THREE.Bone();
          bone.name = prefix + of + j;
          bones.push(bone);
          boneInverses.push(new THREE.Matrix4());
        }
        parent.add(bone);
        parentBind.clone().invert().multiply(bind).decompose(bone.position, bone.quaternion, bone.scale);
        boneInverses[bones.indexOf(bone)].copy(bind).invert();
        parent = bone; parentBind = bind;
      }
    }
    // weights: what the hand family had, shared out like the nearest points of the reference
    const { skinIndex, skinWeight } = mesh.geometry.attributes;
    const slot = new Map(bones.map((x, i) => [short(x), i]));
    for (const q of target) {
      const share = new Map();
      const near = nearest(source, q.p, q.n, 4);
      for (const { q: r, d } of near) for (const [n, w] of r.w) share.set(n, (share.get(n) ?? 0) + (w / r.total) / (d + 1e-4 * size(mesh)));
      const sum = [...share.values()].reduce((t, w) => t + w, 0);
      for (const i of q.ids) {
        const out = new Map();
        for (let j = 0; j < 4; j++) {
          const bi = skinIndex.getComponent(i, j), w = skinWeight.getComponent(i, j);
          if (w && !short(bones[bi]).startsWith(`${side}Hand`)) out.set(bi, w);
        }
        for (const [n, w] of share) out.set(slot.get(n), (w / sum) * q.total);
        const top = [...out].sort((x, y) => y[1] - x[1]).slice(0, 4), t = top.reduce((u, x) => u + x[1], 0);
        for (let j = 0; j < 4; j++) { skinIndex.setComponent(i, j, top[j]?.[0] ?? 0); skinWeight.setComponent(i, j, top[j] ? top[j][1] / t : 0); }
      }
    }
    console.log(`${side} hand: ${target.length} points, hand ${((whole.err / size(mesh)) * 100).toFixed(1)}%, ${errs.join(", ")}`);
  }
  mesh.bind(new THREE.Skeleton(bones, boneInverses), mesh.bindMatrix);
}
