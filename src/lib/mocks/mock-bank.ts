type Entry = { id: number; slug: string };
type Pair = { order: number; items: Entry[] };
type Candidate = { leetcodeId?: number; externalId?: string; url?: string };

export function validateBank(input: unknown, catalog: Candidate[]): Pair[] {
  const ids = new Set<number>();
  const slugs = new Set<string>();
  try {
    if (!Array.isArray(input) || input.length !== 27) throw Error();
    for (const [index, pair] of input.entries()) {
      if (
        pair.order !== index + 1 ||
        !Array.isArray(pair.items) ||
        pair.items.length !== 2
      )
        throw Error();
      for (const { id, slug } of pair.items) {
        if (
          !Number.isSafeInteger(id) ||
          id <= 0 ||
          typeof slug !== "string" ||
          !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug) ||
          ids.has(id) ||
          slugs.has(slug)
        )
          throw Error();
        ids.add(id);
        slugs.add(slug);
      }
    }
    for (const q of catalog) {
      const slug = decodeURIComponent(q.url ?? "")
        .toLowerCase()
        .match(/\/problems\/([^/?#]+)/)?.[1];
      if (
        ids.has(Number(q.leetcodeId)) ||
        ids.has(Number(q.externalId)) ||
        slugs.has(String(q.externalId).trim().toLowerCase()) ||
        (slug && slugs.has(slug))
      )
        throw Error();
    }
    return input;
  } catch {
    throw new Error("Invalid catalog");
  }
}
