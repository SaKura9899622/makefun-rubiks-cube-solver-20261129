// Search driver for the make.fun Rubik's Cube solver bounty.
// The two-phase tables and search itself live in twophase.mjs (make.fun two-phase 1.0.0,
// from cubejs 1.3.2, MIT). This module is original: it looks at the cube and its inverse
// in every orientation-preserving whole-cube placement (24 of them) and, on each view,
// keeps searching for a shorter solution until a fixed node budget is spent. Budgets
// are counted in nodes, never by the clock, so two runs write the same bytes.

import { Cube, FACES, moveName } from './cube.mjs';
import { solve } from './twophase.mjs';

/** Nodes given to every view. The search is first:false, so it spends this looking for shorter answers. */
const VIEW_NODES = 700_000;

function idxToState(i) {
  const face = (i / 9) | 0;
  const n = i % 9;
  const r = (n / 3) | 0;
  const c = n % 3;
  switch (face) {
    case 0: return { x: c - 1, y: 1, z: r - 1, nx: 0, ny: 1, nz: 0 };
    case 1: return { x: 1, y: 1 - r, z: 1 - c, nx: 1, ny: 0, nz: 0 };
    case 2: return { x: c - 1, y: 1 - r, z: 1, nx: 0, ny: 0, nz: 1 };
    case 3: return { x: c - 1, y: -1, z: 1 - r, nx: 0, ny: -1, nz: 0 };
    case 4: return { x: -1, y: 1 - r, z: c - 1, nx: -1, ny: 0, nz: 0 };
    default: return { x: 1 - c, y: 1 - r, z: -1, nx: 0, ny: 0, nz: -1 };
  }
}

function stateToIdx(x, y, z, nx, ny, nz) {
  let face, r, c;
  if (ny === 1) { face = 0; c = x + 1; r = z + 1; }
  else if (nx === 1) { face = 1; r = 1 - y; c = 1 - z; }
  else if (nz === 1) { face = 2; c = x + 1; r = 1 - y; }
  else if (ny === -1) { face = 3; c = x + 1; r = 1 - z; }
  else if (nx === -1) { face = 4; r = 1 - y; c = z + 1; }
  else { face = 5; c = 1 - x; r = 1 - y; }
  return face * 9 + r * 3 + c;
}

const RX = ({ x, y, z, nx, ny, nz }) => ({ x, y: z, z: -y, nx, ny: nz, nz: -ny });
const RY = ({ x, y, z, nx, ny, nz }) => ({ x: z, y, z: -x, nx: nz, ny, nz: -nx });
const RZ = ({ x, y, z, nx, ny, nz }) => ({ x: y, y: -x, z, nx: ny, ny: -nx, nz });
const compose = (a, b) => (s) => a(b(s));
const applyN = (fn, n) => {
  let f = (s) => s;
  for (let i = 0; i < n; i++) f = compose(fn, f);
  return f;
};

/** 24 orientation-preserving placements: each face on top, then four twists around UD. */
function placements() {
  const lift = [(s) => s, RX, applyN(RX, 2), applyN(RX, 3), RZ, applyN(RZ, 3)];
  const out = [];
  for (const up of lift) {
    for (let t = 0; t < 4; t++) out.push(compose(applyN(RY, t), up));
  }
  return out;
}

const PLACEMENTS = placements();

function faceOfNormal(nx, ny, nz) {
  if (ny === 1) return 0;
  if (nx === 1) return 1;
  if (nz === 1) return 2;
  if (ny === -1) return 3;
  if (nx === -1) return 4;
  return 5;
}

/**
 * Place the cube in a whole-cube orientation, then relabel colours so the centres
 * stay U,R,F,D,L,B. Returns the new cube and a map from a move in the new frame
 * back to a move in the original frame.
 */
function place(cube, rot) {
  const src = cube.toFacelets();
  const moved = new Array(54);
  for (let i = 0; i < 54; i++) {
    const s = rot(idxToState(i));
    moved[stateToIdx(s.x, s.y, s.z, s.nx, s.ny, s.nz)] = src[i];
  }
  const relabel = {};
  for (let k = 0; k < 6; k++) relabel[moved[9 * k + 4]] = FACES[k];
  const facelets = moved.map((ch) => relabel[ch]).join('');
  const placed = Cube.fromFacelets(facelets);
  if (placed === null) throw new Error('placement produced no cube');

  const fwd = new Array(6);
  const normals = [
    { x: 0, y: 0, z: 0, nx: 0, ny: 1, nz: 0 },
    { x: 0, y: 0, z: 0, nx: 1, ny: 0, nz: 0 },
    { x: 0, y: 0, z: 0, nx: 0, ny: 0, nz: 1 },
    { x: 0, y: 0, z: 0, nx: 0, ny: -1, nz: 0 },
    { x: 0, y: 0, z: 0, nx: -1, ny: 0, nz: 0 },
    { x: 0, y: 0, z: 0, nx: 0, ny: 0, nz: -1 },
  ];
  for (let g = 0; g < 6; g++) {
    const s = rot(normals[g]);
    fwd[g] = faceOfNormal(s.nx, s.ny, s.nz);
  }
  const back = new Array(6);
  for (let g = 0; g < 6; g++) back[fwd[g]] = g;
  const remapMoves = (moves) => moves.map((m) => back[(m / 3) | 0] * 3 + (m % 3));
  return { placed, remapMoves };
}

function inverseCube(cube) {
  const inv = new Cube();
  for (let i = 0; i < 8; i++) {
    inv.cp[cube.cp[i]] = i;
    inv.co[cube.cp[i]] = (3 - cube.co[i]) % 3;
  }
  for (let i = 0; i < 12; i++) {
    inv.ep[cube.ep[i]] = i;
    inv.eo[cube.ep[i]] = cube.eo[i];
  }
  return inv;
}

function invertMoves(moves) {
  const out = new Array(moves.length);
  for (let i = 0; i < moves.length; i++) {
    const m = moves[moves.length - 1 - i];
    const pow = m % 3;
    out[i] = (m - pow) + (pow === 1 ? 1 : pow === 0 ? 2 : 0);
  }
  return out;
}

function viewsOf(cube) {
  const inv = inverseCube(cube);
  const views = [];
  for (let p = 0; p < PLACEMENTS.length; p++) {
    const a = place(cube, PLACEMENTS[p]);
    views.push({ start: a.placed, toOriginal: a.remapMoves });
    const b = place(inv, PLACEMENTS[p]);
    views.push({
      start: b.placed,
      toOriginal: (moves) => invertMoves(b.remapMoves(moves)),
    });
  }
  return views;
}

/**
 * Solve one cube. Returns an array of move numbers (half-turn metric), or null.
 * Work is bounded by VIEW_NODES on each of the 48 views, never by the clock.
 */
export function solveCube(cube) {
  if (cube.isSolved()) return [];
  const views = viewsOf(cube);
  let bestLen = 23;
  let bestMoves = null;

  for (const v of views) {
    const cap = bestLen - 1;
    if (cap < 0) break;
    const { moves } = solve(v.start, { maxLength: cap, nodes: VIEW_NODES, first: false });
    if (moves === null) continue;
    const orig = v.toOriginal(moves);
    if (orig.length < bestLen) {
      bestLen = orig.length;
      bestMoves = orig;
    }
  }

  if (bestMoves === null) return null;
  if (!cube.clone().apply(bestMoves).isSolved()) throw new Error('search produced a non-solution');
  return bestMoves;
}

export function formatMoves(moves) {
  return moves.map(moveName).join(' ') + '\n';
}
