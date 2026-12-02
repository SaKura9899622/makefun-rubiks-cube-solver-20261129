# Rubik's Cube solver

A Kociemba two-phase solver for make.fun's
[Build the best Rubik's Cube solver, 29 November 2026](https://make.fun/bounty/rubiks-cube-solver-01-run-20261129)
bounty. It searches the cube and its inverse in all 24 whole-cube orientations
and keeps looking for a shorter half-turn-metric solution until a fixed node
budget is spent. Search counts nodes, never the clock, so two runs write
identical bytes.

`cube.mjs` and `twophase.mjs` are derived from cubejs 1.3.2 (MIT) via make.fun's
two-phase 1.0.0 baseline; the search driver in `search.mjs` is original. See
`NOTICE`.

## Run locally

The official harness sets `/input` and `/output`. Outside a container, from a
checkout that also has the kit's practice set, or with the env vars pointed at
it:

```
mkdir -p out
MAKEFUN_INPUT_DIR=/path/to/practice/input MAKEFUN_OUTPUT_DIR=out node main.ts
```

Each `cube.txt` is a 54-letter Kociemba facelet string (faces U,R,F,D,L,B).
Each `solution.txt` is a whitespace-separated half-turn-metric move string
(`U`, `U2`, `U'`, and the same for R,F,D,L,B) and a newline.

No `npm install`. Node 22+ (the official sandbox is Node 22). Tables are built
once at start; a 10-cube practice set finishes well under the 60s wall.
