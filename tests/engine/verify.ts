import type { Cell, World } from "../../src/contracts/board";

export function around(cell: Cell): Cell[] {
  const result: Cell[] = [];
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      if (dx || dy) result.push({ x: cell.x + dx, y: cell.y + dy });
    }
  }
  return result;
}

export function key(cell: Cell): string {
  return `${cell.x}:${cell.y}`;
}

interface Equation {
  variables: string[];
  count: number;
}

/** Independently refute the assumption that target contains a mine. */
export function provablySafe(world: World, target: Cell): boolean {
  return refuteMine(world, target);
}

function refuteMine(world: World, target: Cell, proved?: ReadonlyMap<string, number>): boolean {
  const targetKey = key(target);
  const cells = new Map([[targetKey, target]]);
  const equations = new Map<string, Equation>();
  const affected = new Map<string, Equation[]>();
  const assignment = new Map<string, number>([[targetKey, 1]]);
  const queue: Equation[] = [];

  function discover(variable: Cell): void {
    for (const clue of around(variable)) {
      const clueKey = key(clue);
      if (equations.has(clueKey)) continue;
      const view = world.view(clue);
      if (view.kind !== "revealed") continue;
      const equation: Equation = { variables: [], count: view.adjacentMines };
      for (const neighbour of around(clue)) {
        const state = world.view(neighbour);
        if (state.kind === "exploded") equation.count--;
        if (state.kind !== "hidden" && state.kind !== "flagged") continue;
        const variableKey = key(neighbour);
        // Cut links through cells already proved by the independent rules.
        const known = proved?.get(variableKey);
        if (known !== undefined) {
          equation.count -= known;
          continue;
        }
        cells.set(variableKey, neighbour);
        equation.variables.push(variableKey);
        const links = affected.get(variableKey);
        if (links) links.push(equation);
        else affected.set(variableKey, [equation]);
      }
      equations.set(clueKey, equation);
      queue.push(equation);
    }
  }

  function bounds(equation: Equation): { remaining: number; unknowns: string[] } {
    let remaining = equation.count;
    const unknowns: string[] = [];
    for (const variable of equation.variables) {
      const value = assignment.get(variable);
      if (value === undefined) unknowns.push(variable);
      else remaining -= value;
    }
    return { remaining, unknowns };
  }

  // Discover constraints along forced assignments first. A contradiction
  // already excludes every extension to the rest of the connected component.
  discover(target);
  for (const equation of queue) {
    const { remaining, unknowns } = bounds(equation);
    if (remaining < 0 || remaining > unknowns.length) return true;
    if (remaining !== 0 && remaining !== unknowns.length) continue;
    for (const variable of unknowns) {
      assignment.set(variable, remaining === 0 ? 0 : 1);
      discover(cells.get(variable)!);
      queue.push(...affected.get(variable)!);
    }
  }

  // If propagation did not refute the assumption, collect the rest of the
  // connected frontier and exhaustively search with partial-sum pruning.
  for (const cell of cells.values()) discover(cell);
  const all = [...equations.values()];

  function exists(): boolean {
    const forced: string[] = [];
    let changed = true;
    let branch: string | undefined;
    while (changed) {
      changed = false;
      branch = undefined;
      let smallest = Infinity;
      for (const equation of all) {
        const { remaining, unknowns } = bounds(equation);
        if (remaining < 0 || remaining > unknowns.length) {
          for (const variable of forced) assignment.delete(variable);
          return false;
        }
        if (!unknowns.length) continue;
        if (remaining === 0 || remaining === unknowns.length) {
          for (const variable of unknowns) {
            assignment.set(variable, remaining === 0 ? 0 : 1);
            forced.push(variable);
          }
          changed = true;
        } else if (unknowns.length < smallest) {
          smallest = unknowns.length;
          branch = unknowns[0];
        }
      }
    }
    if (branch === undefined) return true;
    for (const value of [0, 1]) {
      assignment.set(branch, value);
      if (exists()) return true;
    }
    assignment.delete(branch);
    for (const variable of forced) assignment.delete(variable);
    return false;
  }

  return !exists();
}

/** Classify the hint by the weakest sufficient rule and count distinct safe choices. */
export function assessMove(world: World, clues: Iterable<Cell>) {
  const equations: Equation[] = [];
  const cells = new Map<string, Cell>();
  for (const clue of clues) {
    const view = world.view(clue);
    if (view.kind !== "revealed") continue;
    const equation: Equation = { variables: [], count: view.adjacentMines };
    for (const cell of around(clue)) {
      const state = world.view(cell).kind;
      if (state === "exploded") equation.count--;
      if (state === "hidden" || state === "flagged") {
        equation.variables.push(key(cell));
        cells.set(key(cell), cell);
      }
    }
    if (equation.variables.length) equations.push(equation);
  }
  const assigned = new Map<string, number>();
  function force(variables: string[], count: number) {
    if (count !== 0 && count !== variables.length) return;
    for (const id of variables) assigned.set(id, count === 0 ? 0 : 1);
  }
  function propagate(subsets: boolean) {
    let previous;
    do {
      previous = assigned.size;
      const reduced: Equation[] = [];
      for (const equation of equations) {
        let count = equation.count;
        const variables = equation.variables.filter(id => {
          count -= assigned.get(id) ?? 0;
          return !assigned.has(id);
        });
        if (!variables.length) continue;
        force(variables, count);
        reduced.push({ variables, count });
      }
      if (!subsets || previous !== assigned.size) continue;
      for (const a of reduced) for (const b of reduced) {
        if (a.variables.length >= b.variables.length || !a.variables.every(id => b.variables.includes(id))) continue;
        force(b.variables.filter(id => !a.variables.includes(id)), b.count - a.count);
      }
    } while (previous !== assigned.size);
  }
  const hint = key(world.nextSafeMove());
  propagate(false);
  const single = assigned.get(hint) === 0;
  if (assigned.size < cells.size) propagate(true);
  const depth = single ? "single" : assigned.get(hint) === 0 ? "subset" : "enumeration";
  let choices = 0;
  for (const [id, cell] of cells) {
    const safe = assigned.has(id) ? assigned.get(id) === 0 : refuteMine(world, cell, assigned);
    if (safe) choices++;
    else if (id === hint) throw new Error("Unproved hint");
  }
  if (!cells.has(hint)) throw new Error("Hint outside frontier");
  return { depth, choices } as const;
}
