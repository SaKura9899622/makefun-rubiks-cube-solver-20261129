// Two-phase Rubik's Cube solver for make.fun's
// "Build the best Rubik's Cube solver, 29 November 2026".
// Reads /input/<id>/cube.txt (54-letter Kociemba facelets) and writes
// /output/<id>/solution.txt (half-turn-metric moves and a newline).
// Search is node-budgeted, never clock-budgeted, so two runs match byte for byte.cc
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Cube } from './cube.mjs';
import { initTables } from './twophase.mjs';
import { formatMoves, solveCube } from './search.mjs';

const I = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const O = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

initTables();
for (const id of readdirSync(I).sort()) {
  const cube = Cube.fromFacelets(readFileSync(join(I, id, 'cube.txt'), 'utf8').trim());
  if (cube === null) throw new Error(`${id}/cube.txt names no cube`);
  const moves = solveCube(cube);
  if (moves === null) throw new Error(`${id} has no solution within the search`);
  mkdirSync(join(O, id), { recursive:true });
  writeFileSync(join(O, id, 'solution.txt'), formatMoves(moves));
}
