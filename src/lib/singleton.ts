// One instance per server process. Next.js dev may load a module several times
// (one bundle per route), so plain module state would not be shared.
export function singleton<T>(key: string, create: () => T): T {
  const g = globalThis as unknown as Record<string, T>;
  const k = `__santa_elf_${key}`;
  if (!(k in g)) g[k] = create();
  return g[k];
}
