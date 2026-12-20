import type { Cell } from "../contracts/board";
import { cellKey, neighbours } from "./coordinates";

/** Only observations available to the player. Flags are unknown cells. */
export interface SolverView {
  revealedNumber(cell: Cell): number | undefined;
  isKnownMine(cell: Cell): boolean;
}

export interface Constraint {
  cells: readonly Cell[];
  mines: number;
}

export interface Deductions {
  safe: Cell[];
  mines: Cell[];
}

type Assignment = Map<string, { cell: Cell; mine: boolean }>;

export function readConstraints(view: SolverView, clues: Iterable<Cell>,
  earlierProofs?: ReadonlyMap<string, boolean>): Constraint[] {
  const constraints: Constraint[] = [];
  for (const clue of clues) {
    const number = view.revealedNumber(clue);
    if (number === undefined) continue;
    let mines = number;
    const cells: Cell[] = [];
    for (const cell of neighbours(clue)) {
      if (view.isKnownMine(cell)) mines--;
      else if (view.revealedNumber(cell) === undefined) {
        const proved = earlierProofs?.get(cellKey(cell));
        if (proved === true) mines--;
        else if (proved === undefined) cells.push(cell);
      }
    }
    if (cells.length) constraints.push({ cells, mines });
  }
  return constraints;
}

function remaining(constraint: Constraint, assignment: Assignment): Constraint {
  let mines = constraint.mines;
  const cells: Cell[] = [];
  for (const cell of constraint.cells) {
    const known = assignment.get(cellKey(cell));
    if (known === undefined) cells.push(cell);
    else if (known.mine) mines--;
  }
  return { cells, mines };
}

function propagate(constraints: readonly Constraint[], assignment: Assignment): void {
  let changed = true;
  while (changed) {
    changed = false;
    for (const constraint of constraints) {
      const { cells, mines } = remaining(constraint, assignment);
      if (cells.length && (mines === 0 || mines === cells.length)) {
        for (const cell of cells) assignment.set(cellKey(cell), { cell, mine: mines !== 0 });
        changed = true;
      }
    }
  }
}

function deductions(assignment: Assignment): Deductions {
  const result: Deductions = { safe: [], mines: [] };
  for (const { cell, mine } of assignment.values()) {
    (mine ? result.mines : result.safe).push(cell);
  }
  return result;
}

/** If a clue needs zero more mines, all its unknowns are safe, and vice versa. */
export function singleCellRules(constraints: readonly Constraint[]): Deductions {
  const assignment: Assignment = new Map();
  propagate(constraints, assignment);
  return deductions(assignment);
}

/** Subtract a smaller clue's unknown set from a containing clue. */
export function subsetRules(constraints: readonly Constraint[]): Deductions {
  const assignment: Assignment = new Map();
  propagate(constraints, assignment);
  let changed = true;
  while (changed) {
    changed = false;
    const reduced = constraints.map(constraint => remaining(constraint, assignment))
      .filter(constraint => constraint.cells.length > 0);
    const keys = reduced.map(constraint => new Set(constraint.cells.map(cellKey)));
    for (const [i, small] of reduced.entries()) {
      for (const [j, large] of reduced.entries()) {
        if (small.cells.length >= large.cells.length) continue;
        const largeKeys = keys[j]!;
        if (!small.cells.every(cell => largeKeys.has(cellKey(cell)))) continue;
        const difference = large.cells.filter(cell => !keys[i]!.has(cellKey(cell)));
        const mines = large.mines - small.mines;
        if (mines !== 0 && mines !== difference.length) continue;
        for (const cell of difference) {
          const key = cellKey(cell);
          if (!assignment.has(key)) {
            assignment.set(key, { cell, mine: mines !== 0 });
            changed = true;
          }
        }
      }
    }
    if (changed) propagate(constraints, assignment);
  }
  return deductions(assignment);
}

function components(constraints: readonly Constraint[]): Constraint[][] {
  const byCell = new Map<string, Constraint[]>();
  for (const constraint of constraints) {
    for (const cell of constraint.cells) {
      const key = cellKey(cell);
      const list = byCell.get(key);
      if (list) list.push(constraint);
      else byCell.set(key, [constraint]);
    }
  }
  const seen = new Set<Constraint>();
  const result: Constraint[][] = [];
  for (const start of constraints) {
    if (seen.has(start)) continue;
    const component = [start];
    seen.add(start);
    for (const constraint of component) {
      for (const cell of constraint.cells) {
        for (const other of byCell.get(cellKey(cell))!) {
          if (seen.has(other)) continue;
          seen.add(other);
          component.push(other);
        }
      }
    }
    result.push(component);
  }
  return result;
}

const MAX_COMPONENT_CELLS = 14;

function enumerate(constraints: readonly Constraint[], assignment: Assignment): void {
  const byKey = new Map<string, Cell>();
  for (const { cells } of constraints) {
    for (const cell of cells) byKey.set(cellKey(cell), cell);
  }
  if (byKey.size > MAX_COMPONENT_CELLS) return;
  const cells = [...byKey.values()];
  const indices = new Map(cells.map((cell, i) => [cellKey(cell), i]));
  const linked = cells.map((): number[] => []);
  const targets = constraints.map(({ cells: unknowns, mines }, constraintIndex) => {
    for (const cell of unknowns) linked[indices.get(cellKey(cell))!]!.push(constraintIndex);
    return { mines, unknown: unknowns.length };
  });
  const order = cells.map((_, i) => i).sort((a, b) => linked[b]!.length - linked[a]!.length);
  const values = new Uint8Array(cells.length);
  const possible = new Uint8Array(cells.length);
  let solutions = 0;
  let undecided = cells.length;

  function search(depth: number): void {
    if (depth === order.length) {
      solutions++;
      for (let i = 0; i < cells.length; i++) {
        if (possible[i] === 3) continue;
        possible[i] = possible[i]! | (1 << values[i]!);
        if (possible[i] === 3) undecided--;
      }
      return;
    }
    const index = order[depth]!;
    for (const value of [0, 1]) {
      values[index] = value;
      let feasible = true;
      for (const targetIndex of linked[index]!) {
        const target = targets[targetIndex]!;
        target.unknown--;
        target.mines -= value;
        if (target.mines < 0 || target.mines > target.unknown) feasible = false;
      }
      if (feasible) search(depth + 1);
      for (const targetIndex of linked[index]!) {
        const target = targets[targetIndex]!;
        target.unknown++;
        target.mines += value;
      }
      if (!undecided) return;
    }
  }

  search(0);
  if (!solutions) return;
  for (const [i, cell] of cells.entries()) {
    if (possible[i] === 1 || possible[i] === 2) {
      assignment.set(cellKey(cell), { cell, mine: possible[i] === 2 });
    }
  }
}

/** Try every feasible placement in each small connected frontier component. */
export function enumerationRules(constraints: readonly Constraint[]): Deductions {
  const assignment: Assignment = new Map();
  propagate(constraints, assignment);
  const reduced = constraints.map(constraint => remaining(constraint, assignment))
    .filter(constraint => constraint.cells.length > 0);
  for (const component of components(reduced)) enumerate(component, assignment);
  return deductions(assignment);
}

export function solveFrontier(view: SolverView, clues: Iterable<Cell>,
  earlierProofs?: ReadonlyMap<string, boolean>): Deductions {
  const constraints = readConstraints(view, clues, earlierProofs);
  const singles = singleCellRules(constraints);
  if (singles.safe.length) return singles;
  const subsets = subsetRules(constraints);
  if (subsets.safe.length) return subsets;
  const enumerated = enumerationRules(constraints);
  return { safe: enumerated.safe, mines: [...subsets.mines, ...enumerated.mines] };
}
