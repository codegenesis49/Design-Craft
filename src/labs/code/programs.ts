// The list of programs behind the Python Editor.
export type Program = { id: string; name: string; code: string };
export type Programs = { open: string; list: Program[] };

/** Adds a program and opens it. A name already in use gets a number. */
export function addProgram(all: Programs, name: string, code: string): Programs {
  const used = new Set(all.list.map((p) => p.name));
  const base = (name.trim() || 'New program').slice(0, 36);
  let unique = base;
  for (let n = 2; used.has(unique); n++) unique = `${base} ${n}`;
  const id = String(Math.max(0, ...all.list.map((p) => Number(p.id) || 0)) + 1);
  return { open: id, list: [...all.list, { id, name: unique, code }] };
}

/** Removes a program. There is always at least one left to type in. */
export function removeProgram(all: Programs, id: string): Programs {
  const at = all.list.findIndex((p) => p.id === id);
  const list = all.list.filter((p) => p.id !== id);
  if (!list.length) return { open: '1', list: [{ id: '1', name: 'New program', code: '' }] };
  return { open: all.open === id ? list[Math.min(at, list.length - 1)].id : all.open, list };
}

/** A safe .py file name. */
export const fileName = (name: string) => `${name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'program'}.py`;
