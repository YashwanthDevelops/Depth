import { expect, test } from "vitest";
import { validateBank } from "../../src/lib/mocks/mock-bank";

const pairs = Array.from({ length: 27 }, (_, i) => ({
  order: i + 1,
  items: [0, 1].map((j) => ({
    id: 90000 + i * 2 + j,
    slug: "fiction-" + (i * 2 + j),
  })),
}));
test("private import rejects broken ordering, duplicate identities and practice conflicts without naming items", () => {
  expect(validateBank(pairs, [])).toHaveLength(27);
  for (const bad of [
    pairs.slice(1),
    [...pairs].reverse(),
    [
      { order: 1, items: [pairs[0].items[0], pairs[0].items[0]] },
      ...pairs.slice(1),
    ],
  ])
    expect(() => validateBank(bad, [])).toThrow(/^Invalid catalog$/);
  for (const conflict of [
    { leetcodeId: 90001 },
    { url: "https://leetcode.com/problems/fiction-1/description/?x" },
  ])
    expect(() => validateBank(pairs, [conflict])).toThrow(/^Invalid catalog$/);
});
