import type { ActiveTimeInterval, TheoryTimeRecord, TopicTheoryOverride } from "./types";

export const STARTER_THEORY_VERSION = 1;

export interface TopicStarterTheory {
  topicId: string;
  title: string;
  order: number;
  intuition: string;
  operations: string;
  complexity: string;
  recognition: string;
  pitfalls: string;
  prerequisites: string;
  javaGuidance: string;
}

export interface MergedTopicTheory {
  topicId: string;
  starter: TopicStarterTheory;
  personalNotes: string;
  personalPitfalls: string;
  personalJavaNotes: string;
  baseVersion: number;
  hasNewerStarterVersion: boolean;
  updatedAt?: string;
}

const STARTER_THEORY_LIST: readonly TopicStarterTheory[] = [
  {
    topicId: "topic-1",
    title: "Arrays",
    order: 1,
    intuition: "Contiguous memory gives constant-time index lookup and strong cache locality; most array problems exploit linear scans, in-place partitioning, or prefix precomputation.",
    operations: "Access by index, overwrite, traverse, swap, reverse slice, copy/resize, rotate.",
    complexity: "Access O(1), scan O(n), insert/delete at end amortized O(1), insert/delete in middle O(n).",
    recognition: "Contiguous sequences, subarrays, in-place updates, frequency counting, index-as-hash problems.",
    pitfalls: "Off-by-one bounds (i < n vs i <= n - 1), integer overflow in sums/products, mutating while iterating, empty/single-element inputs.",
    prerequisites: "Basic Java syntax and loops.",
    javaGuidance: "Prefer primitive int[] for speed. Use Arrays.fill, Arrays.copyOf, Arrays.sort, and System.arraycopy. Avoid ArrayList<Integer> in tight inner loops when sizes are known.",
  },
  {
    topicId: "topic-2",
    title: "Strings",
    order: 2,
    intuition: "Java strings are immutable character sequences. Efficient algorithms avoid repeated concatenation by using StringBuilder or char[] buffers.",
    operations: "Length, charAt, substring, compare, reverse, split, frequency counting, pattern matching.",
    complexity: "charAt O(1), substring/concatenation O(k), char[] mutation O(1) per index, full scan O(n).",
    recognition: "Anagrams, palindromes, parsing, tokenization, substrings, character frequency maps.",
    pitfalls: "Comparing Strings with == instead of .equals(), O(n^2) concatenation inside loops, Unicode/surrogate handling, trailing spaces or empty strings.",
    prerequisites: "Arrays.",
    javaGuidance: "Use StringBuilder for construction, toCharArray() for in-place work, and int[26] or int[128] instead of HashMap<Character, Integer> for ASCII alphabets.",
  },
  {
    topicId: "topic-3",
    title: "Hashing",
    order: 3,
    intuition: "Hashing trades extra memory to turn repeated linear lookups into average constant-time membership, counting, or grouping checks.",
    operations: "Insert, lookup, delete, increment count, group by canonical key, deduplicate.",
    complexity: "Average O(1) put/get/contains; O(n) worst case on pathological collisions; space O(n).",
    recognition: "Two-sum complements, duplicate detection, frequency counts, grouping anagrams, seen-state tracking.",
    pitfalls: "Mutable keys in HashMap/HashSet, missing equals()/hashCode() overrides, assuming HashMap preserves order, null handling.",
    prerequisites: "Arrays, Strings.",
    javaGuidance: "Use HashMap/HashSet for general lookups, LinkedHashMap for insertion/LRU order, and map.merge(k, 1, Integer::sum) or getOrDefault for counters.",
  },
  {
    topicId: "topic-4",
    title: "Sorting",
    order: 4,
    intuition: "Sorting imposes total order so equal elements become adjacent, greedy choices become clear, and two pointers or binary search become valid.",
    operations: "Compare, swap, partition, merge, custom comparator ordering, k-way order maintenance.",
    complexity: "Comparison sort O(n log n) time; counting/radix O(n + k); TimSort O(n) auxiliary space, primitive Dual-Pivot Quicksort O(log n) stack.",
    recognition: "Interval overlap, deduplication, k-th order statistics, custom ranking, matching two sorted lists.",
    pitfalls: "Comparator overflow from (a - b), violating strict weak ordering, mutating input when original indices are required.",
    prerequisites: "Arrays.",
    javaGuidance: "Always use Integer.compare(a, b) or Comparator.comparingInt(...). Arrays.sort(int[]) is fast for primitives; Collections.sort/List.sort is stable for objects.",
  },
  {
    topicId: "topic-5",
    title: "Two pointers",
    order: 5,
    intuition: "Two indices advance monotonically across a sequence so each element is visited at most once or twice, eliminating nested loops.",
    operations: "Converging ends (left/right), fast/slow cycle or partition, merging two sorted sequences.",
    complexity: "O(n) time after any required sorting; O(1) extra space.",
    recognition: "Sorted pairs/triplets, palindromes, in-place deduplication, partitioning, trapping water, linked-list midpoints.",
    pitfalls: "Forgetting to skip duplicates in 3Sum/4Sum, crossing pointers without loop exit, applying converging pointers to unsorted data.",
    prerequisites: "Arrays, Sorting.",
    javaGuidance: "Keep loop invariants explicit (while (left < right)) and advance the pointer that cannot participate in a better answer.",
  },
  {
    topicId: "topic-6",
    title: "Sliding window",
    order: 6,
    intuition: "Maintain aggregate state for a contiguous subarray [left, right] as the right bound expands and the left bound shrinks whenever a constraint breaks or holds.",
    operations: "Expand right, update window state, shrink left while invalid/valid, record best window or count.",
    complexity: "O(n) amortized time because left and right each move forward at most n times; O(k) space for window state.",
    recognition: "Longest/shortest/count contiguous subarray or substring with a monotonic constraint.",
    pitfalls: "Non-monotonic data (e.g., negative numbers with sum targets), forgetting to decrement counts/delete zero keys, computing length as r - l instead of r - l + 1.",
    prerequisites: "Arrays, Strings, Hashing.",
    javaGuidance: "Use int[] frequency arrays for fixed alphabets and track a distinct/matched counter instead of scanning the map each step.",
  },
  {
    topicId: "topic-7",
    title: "Prefix sums and range updates",
    order: 7,
    intuition: "Precompute cumulative aggregates so any range sum is a single subtraction; invert the idea with difference arrays for batch range additions.",
    operations: "Build prefix array, query range [l, r], prefix+HashMap count for target sum, difference array apply & reconstruct.",
    complexity: "Build O(n), range query O(1), range add O(1) on difference array; space O(n).",
    recognition: "Multiple range-sum queries, subarray sum equals k with negatives, balance indices, overlapping interval deltas.",
    pitfalls: "Off-by-one padding (use length n + 1 with prefix[0] = 0), forgetting to seed map with {0: 1}, integer overflow (use long[]).",
    prerequisites: "Arrays, Hashing.",
    javaGuidance: "Use long[] for prefix sums when values can reach 10^9 and n is 10^5+. Pad 2D prefix grids with an extra row and column of zeros.",
  },
  {
    topicId: "topic-8",
    title: "Binary search",
    order: 8,
    intuition: "Whenever a predicate flips monotonically from false to true (or true to false) over a range, halving the search space finds the boundary logarithmically.",
    operations: "Exact lookup, lower_bound (first >= x), upper_bound (first > x), binary search on answer, rotated array search.",
    complexity: "O(log n) iterations times O(check) per feasibility predicate; O(1) extra space.",
    recognition: "Sorted array, rotated sorted array, peak finding, minimize the maximum / maximize the minimum.",
    pitfalls: "Midpoint overflow ((lo + hi) / 2), infinite loops from lo = mid with floor mid, inconsistent inclusive/exclusive bounds.",
    prerequisites: "Arrays, Sorting.",
    javaGuidance: "Use int mid = lo + (hi - lo) / 2; and pick one invariant template (e.g., while (lo < hi) with hi = mid or lo = mid + 1). Arrays.binarySearch returns -(insertionPoint) - 1 when absent.",
  },
  {
    topicId: "topic-9",
    title: "Matrices",
    order: 9,
    intuition: "2D grids map row/column coordinates into structured traversals, in-place transforms, prefix sums, or implicit 4/8-neighbor graphs.",
    operations: "Row/col traversal, spiral/diagonal walk, transpose + reverse rotation, boundary checks, 2D prefix sum.",
    complexity: "Full scan O(m * n), transpose/rotate in-place O(n^2) time and O(1) space.",
    recognition: "Grid simulation, matrix rotation, zeroing rows/cols, sorted 2D search, flood fill/BFS.",
    pitfalls: "Swapping m (rows) and n (cols), overwriting cells before reading them, empty grid checks (grid.length == 0).",
    prerequisites: "Arrays.",
    javaGuidance: "Define static final int[][] DIRS = {{1,0},{-1,0},{0,1},{0,-1}}; and guard bounds with r >= 0 && r < m && c >= 0 && c < n.",
  },
  {
    topicId: "topic-10",
    title: "Intervals",
    order: 10,
    intuition: "Sorting intervals by start (or end) time turns overlap detection, merging, and scheduling into a single linear sweep.",
    operations: "Sort, merge overlapping, insert interval, count concurrent rooms (sweep line / min-heap), select non-overlapping.",
    complexity: "O(n log n) due to sorting; O(n) output/auxiliary space.",
    recognition: "Meetings, calendars, ranges [start, end], overlapping segments, minimum arrows/rooms.",
    pitfalls: "Sorting by start when greedy selection needs end time, open vs closed endpoint equality (<= vs <), mutating input array unexpectedly.",
    prerequisites: "Arrays, Sorting.",
    javaGuidance: "Sort with Arrays.sort(intervals, (a, b) -> Integer.compare(a[0], b[0])); and prefer List<int[]> converted via toArray(new int[0][]).",
  },
  {
    topicId: "topic-11",
    title: "Mathematics and number theory",
    order: 11,
    intuition: "Algebraic identities, modular arithmetic, GCD, and prime factorization shrink brute-force iterations to logarithmic or sqrt(n) time.",
    operations: "Euclidean GCD/LCM, sieve of Eratosthenes, fast exponentiation, modular arithmetic, digit manipulation.",
    complexity: "GCD O(log min(a, b)), fast power O(log e), sieve O(n log log n), trial division O(sqrt(n)).",
    recognition: "Divisibility, primes, modular answers (1e9 + 7), combinatorics, geometry, overflow-sensitive arithmetic.",
    pitfalls: "Negative modulo in Java (-1 % m == -1), intermediate multiplication overflow before taking mod, dividing by zero.",
    prerequisites: "Arrays.",
    javaGuidance: "Use long for intermediate modular products and normalize negatives with ((x % mod) + mod) % mod. Avoid Math.pow for exact integer powers.",
  },
  {
    topicId: "topic-12",
    title: "Bit manipulation",
    order: 12,
    intuition: "Operations on binary representations execute in parallel across all 32 or 64 bits, enabling compact masks, parity checks, and O(1) toggles.",
    operations: "AND, OR, XOR, NOT, shifts, test/set/clear/toggle bit, lowest set bit (x & -x), clear lowest set bit (x & (x - 1)).",
    complexity: "O(1) per bitwise op; O(k) to iterate over set bits; O(2^n) for subset bitmask enumeration.",
    recognition: "Single/unique number (XOR), power of two, bit counts, small-set subsets (n <= 20), parity.",
    pitfalls: "Java operator precedence (== binds tighter than &/^/|), signed right shift >> vs unsigned >>>, shifting int by >= 32 wraps mod 32.",
    prerequisites: "Mathematics and number theory.",
    javaGuidance: "Parenthesize bitwise expressions like ((x & 1) == 0). Use Integer.bitCount, Integer.numberOfLeadingZeros, and 1L << k for 64-bit masks.",
  },
  {
    topicId: "topic-13",
    title: "Recursion",
    order: 13,
    intuition: "Express a problem in terms of smaller instances of itself with clear base cases, delegating subproblem state to the call stack.",
    operations: "Define base case, decompose subproblem, combine returned results, manage call-stack depth.",
    complexity: "Time depends on recurrence (Master theorem / recursion tree); space O(depth) for the call stack.",
    recognition: "Self-similar structures, divide and conquer, tree traversals, nested grammars, recurrence relations.",
    pitfalls: "Missing or unreachable base case causing StackOverflowError, recomputing overlapping subproblems without memoization, mutating shared state unintentionally.",
    prerequisites: "Arrays, Strings.",
    javaGuidance: "Pass index bounds (lo, hi) instead of copying subarrays. Remember Java does not perform tail-call optimization.",
  },
  {
    topicId: "topic-14",
    title: "Backtracking",
    order: 14,
    intuition: "Explore a decision tree with depth-first search: choose an option, recurse to explore, then undo the choice to restore state cleanly.",
    operations: "Choose, recurse, unchoose (backtrack), prune invalid branches early, skip duplicates at the same depth.",
    complexity: "Exponential worst case (e.g., O(2^n) subsets, O(n!) permutations) times O(n) to copy solutions.",
    recognition: "Generate all subsets, combinations, permutations, partitions, constraint satisfaction (N-Queens, Sudoku).",
    pitfalls: "Adding mutable path list directly instead of new ArrayList<>(path), forgetting to undo state, duplicate outputs from unsorted inputs.",
    prerequisites: "Recursion, Sorting.",
    javaGuidance: "Reuse a single List<Integer> or char[] buffer and snapshot with new ArrayList<>(path) at leaf/valid states.",
  },
  {
    topicId: "topic-15",
    title: "Linked lists",
    order: 15,
    intuition: "Nodes linked by references allow O(1) splicing without shifting memory, at the cost of O(n) traversal to reach a position.",
    operations: "Traverse, insert/delete with dummy head, reverse in place, find middle (slow/fast), detect cycle, merge sorted lists.",
    complexity: "Traversal/search O(n), head insert/delete O(1), splice given predecessor O(1); O(1) extra space iteratively.",
    recognition: "Pointer rewiring, cycle detection, k-th from end, LRU cache (with HashMap), reordering without extra arrays.",
    pitfalls: "NullPointerException on head/tail/next.next, losing reference to rest of list before rewiring, forgetting to detach tail cycle.",
    prerequisites: "Two pointers.",
    javaGuidance: "Use a sentinel ListNode dummy = new ListNode(0, head); to unify head deletions and edge cases. Return dummy.next.",
  },
  {
    topicId: "topic-16",
    title: "Stacks",
    order: 16,
    intuition: "LIFO order matches nested structures and deferred decisions; monotonic stacks maintain sorted candidates to find next greater/smaller elements in O(n).",
    operations: "Push, pop, peek, monotonic pop-while-violated, evaluate nested expressions.",
    complexity: "O(1) per push/pop/peek; monotonic stack is O(n) amortized as each element is pushed and popped at most once.",
    recognition: "Balanced brackets, next greater/smaller element, histogram area, undo/backtracking, iterative DFS, expression parsing.",
    pitfalls: "Calling pop()/peek() on an empty stack, storing values when indices are needed for width/distance calculations, strict vs non-strict comparator on duplicates.",
    prerequisites: "Arrays, Strings.",
    javaGuidance: "Use ArrayDeque<Integer> instead of legacy synchronized Stack<Integer>. Push indices for monotonic stacks.",
  },
  {
    topicId: "topic-17",
    title: "Queues and deques",
    order: 17,
    intuition: "FIFO queues expand frontiers level by level (BFS); double-ended queues maintain monotonic sliding-window extrema in O(n).",
    operations: "Offer/add back, poll/remove front, peek ends, monotonic deque eviction from back and front.",
    complexity: "O(1) amortized per enqueue/dequeue; sliding window max/min is O(n) total.",
    recognition: "Level-order BFS, shortest path in unweighted graph, sliding window maximum/minimum, task scheduling, circular buffers.",
    pitfalls: "Adding null to ArrayDeque (throws NPE), forgetting to expire out-of-window indices from the front of a monotonic deque.",
    prerequisites: "Arrays, Stacks.",
    javaGuidance: "Prefer ArrayDeque over LinkedList for queues and deques; ArrayDeque has better cache locality and lower allocation overhead.",
  },
  {
    topicId: "topic-18",
    title: "Greedy algorithms",
    order: 18,
    intuition: "Make the locally optimal choice at each step when an exchange argument or matroid-like property guarantees it leads to a global optimum.",
    operations: "Sort by decision metric, scan once maintaining best frontier/resource, exchange check.",
    complexity: "Usually O(n log n) with sorting or a heap, or O(n) for linear frontier sweeps.",
    recognition: "Interval scheduling, jump reachability, gas station, task assignment, fractional knapsack, lexicographically smallest results.",
    pitfalls: "Assuming greedy works without testing counterexamples (e.g., arbitrary coin denominations require DP), sorting by the wrong key.",
    prerequisites: "Sorting, Intervals, Heaps and priority queues.",
    javaGuidance: "Quickly test your greedy heuristic against a small counterexample before coding; if a local choice can block a strictly better global pairing, switch to DP.",
  },
  {
    topicId: "topic-19",
    title: "Heaps and priority queues",
    order: 19,
    intuition: "Binary heaps keep the extreme element (min or max) immediately accessible while supporting logarithmic insertions and removals.",
    operations: "Offer, poll extreme, peek extreme, maintain size-k heap for top-k, merge k sorted streams, two-heap median.",
    complexity: "Peek O(1), offer/poll O(log n), heapify O(n), top-k maintenance O(n log k).",
    recognition: "K-th largest/smallest, streaming median, Dijkstra, Prim, merge k sorted lists, task cooldown scheduling.",
    pitfalls: "Using a max-heap when a min-heap of size k is needed, comparator overflow (b - a), calling remove(obj) inside hot loops (O(n)).",
    prerequisites: "Arrays, Sorting.",
    javaGuidance: "Default PriorityQueue is a min-heap. For max-heap use new PriorityQueue<>(Collections.reverseOrder()) or (a, b) -> Integer.compare(b, a). Guard against empty poll().",
  },
  {
    topicId: "topic-20",
    title: "Binary trees",
    order: 20,
    intuition: "Hierarchical acyclic graphs where every subtree is an independent smaller tree; choose DFS for path/subtree aggregation and BFS for level-by-level queries.",
    operations: "Preorder/inorder/postorder DFS, level-order BFS, height, diameter, lowest common ancestor, serialize/deserialize.",
    complexity: "O(n) time visiting each node once; O(h) DFS stack space (O(log n) balanced, O(n) skewed); O(w) BFS queue space.",
    recognition: "Root-to-leaf paths, subtree properties, tree construction from traversals, vertical/level views, LCA.",
    pitfalls: "Null root checks, confusing global answer update with value returned to parent, skewed tree recursion depth.",
    prerequisites: "Recursion, Queues and deques.",
    javaGuidance: "Return a clean summary value (or small helper object/int[]) from postorder recursion and track global optima in a field or 1-element array.",
  },
  {
    topicId: "topic-21",
    title: "Binary search trees",
    order: 21,
    intuition: "Every node enforces left < root < right; inorder traversal yields sorted order and search paths prune half the tree when balanced.",
    operations: "Search, insert, delete (replace with inorder successor), validate with (min, max) bounds, floor/ceil, LCA.",
    complexity: "O(h) per operation (O(log n) balanced, O(n) degenerate).",
    recognition: "Ordered tree queries, k-th smallest in tree, validate BST, trim/recover BST, successor/predecessor.",
    pitfalls: "Validating only immediate children instead of full ancestor bounds, using Integer.MIN_VALUE/MAX_VALUE as sentinels instead of nullable Integer or long.",
    prerequisites: "Binary trees, Binary search.",
    javaGuidance: "Pass (long min, long max) or (Integer low, Integer high) when validating BSTs. For built-in balanced BST maps/sets, use TreeMap and TreeSet.",
  },
  {
    topicId: "topic-22",
    title: "Tries",
    order: 22,
    intuition: "A prefix tree shares common string prefixes along root-to-node paths, enabling O(L) lookup independent of dictionary size.",
    operations: "Insert word, exact search, startsWith prefix check, delete/prune, DFS wildcard search, bitwise XOR trie.",
    complexity: "O(L) per insert/search where L is word length; space proportional to total distinct prefix nodes * alphabet size.",
    recognition: "Autocomplete, prefix matching, word search II on grids, dictionary word replacement, maximum XOR pair.",
    pitfalls: "Forgetting isEnd flag (confusing prefix with full word), excessive memory on large alphabets when using arrays.",
    prerequisites: "Strings, Binary trees, Backtracking.",
    javaGuidance: "Use TrieNode[] children = new TrieNode[26] for lowercase ASCII; switch to Map<Character, TrieNode> for arbitrary alphabets.",
  },
  {
    topicId: "topic-23",
    title: "Graphs",
    order: 23,
    intuition: "Graphs generalize trees with cycles and arbitrary connectivity; model states as nodes and transitions as edges, then pick BFS, DFS, topological sort, or Dijkstra.",
    operations: "Adjacency list build, DFS/BFS traversal, cycle detection, Kahn's topological sort, Dijkstra, Bellman-Ford, MST.",
    complexity: "BFS/DFS/Topo O(V + E), Dijkstra O((V + E) log V) with non-negative weights.",
    recognition: "Connected components, shortest path, prerequisites/dependencies, bipartite check, multi-source spread, state-space search.",
    pitfalls: "Forgetting visited array (infinite loops on cycles), using BFS on weighted graphs, stale heap entries in Dijkstra, disconnected components.",
    prerequisites: "Hashing, Recursion, Queues and deques, Heaps and priority queues.",
    javaGuidance: "Build adjacency lists as List<List<Integer>> or List<int[]>[] for weighted edges. In Dijkstra, skip popped entries when d > dist[u].",
  },
  {
    topicId: "topic-24",
    title: "Disjoint sets",
    order: 24,
    intuition: "Union-Find maintains dynamic connected components using parent pointers; path compression and union by rank/size keep operations nearly constant time.",
    operations: "MakeSet, find with path compression, union by rank/size, connected check, track component count and size.",
    complexity: "O(alpha(n)) amortized per find/union (effectively O(1)); O(n) space.",
    recognition: "Dynamic connectivity, redundant edge/cycle detection in undirected graphs, Kruskal's MST, accounts merge, grid islands merging.",
    pitfalls: "Forgetting to decrement component count only when rootX != rootY, missing path compression, applying DSU to directed cycle detection.",
    prerequisites: "Arrays, Graphs.",
    javaGuidance: "Keep int[] parent and int[] size (or rank) inside a compact DSU helper class. Always compare find(a) == find(b), never parent[a] == parent[b].",
  },
  {
    topicId: "topic-25",
    title: "Dynamic programming",
    order: 25,
    intuition: "Cache answers to overlapping subproblems arranged in a DAG of states: define state, transition, base cases, and evaluation order (top-down or bottom-up).",
    operations: "1D/2D DP, knapsack (0/1 and unbounded), subsequence/LIS/LCS, interval DP, grid DP, state compression, space optimization.",
    complexity: "Number of states times transition cost per state; space often reducible to O(row) or O(1).",
    recognition: "Optimal substructure + overlapping subproblems: count ways, min/max cost, feasibility (can partition/break), longest sequence.",
    pitfalls: "Wrong loop direction in 0/1 vs unbounded knapsack, uninitialized memo sentinel colliding with valid answer (0 or -1), off-by-one base cases.",
    prerequisites: "Recursion, Backtracking, Arrays.",
    javaGuidance: "Start top-down with Integer[] memo (null means uncomputed) to validate recurrence cleanly, then convert to bottom-up primitive int[]/long[] if needed.",
  },
];

export const STARTER_THEORY_BY_TOPIC_ID: Readonly<Record<string, TopicStarterTheory>> =
  Object.fromEntries(STARTER_THEORY_LIST.map((entry) => [entry.topicId, entry]));

export function getAllStarterTheory(): readonly TopicStarterTheory[] {
  return STARTER_THEORY_LIST;
}

export function mergeStarterTheoryWithOverride(
  topicId: string,
  override?: TopicTheoryOverride | null,
): MergedTopicTheory | null {
  const starter = STARTER_THEORY_BY_TOPIC_ID[topicId];
  if (!starter) return null;
  if (!override) {
    return {
      topicId,
      starter,
      personalNotes: "",
      personalPitfalls: "",
      personalJavaNotes: "",
      baseVersion: STARTER_THEORY_VERSION,
      hasNewerStarterVersion: false,
    };
  }
  return {
    topicId,
    starter,
    personalNotes: override.personalNotes,
    personalPitfalls: override.personalPitfalls,
    personalJavaNotes: override.personalJavaNotes,
    baseVersion: override.baseVersion,
    hasNewerStarterVersion: override.baseVersion < STARTER_THEORY_VERSION,
    updatedAt: override.updatedAt,
  };
}

export function mergeTimeIntervals(
  intervals: readonly ActiveTimeInterval[],
): ActiveTimeInterval[] {
  const valid = intervals
    .filter((iv) => Number.isFinite(iv.startMs) && Number.isFinite(iv.endMs) && iv.endMs > iv.startMs)
    .sort((a, b) => a.startMs - b.startMs || a.endMs - b.endMs);
  if (valid.length === 0) return [];

  const merged: ActiveTimeInterval[] = [{ ...valid[0] }];
  for (let i = 1; i < valid.length; i++) {
    const curr = valid[i];
    const last = merged[merged.length - 1];
    if (curr.startMs <= last.endMs) {
      last.endMs = Math.max(last.endMs, curr.endMs);
    } else {
      merged.push({ ...curr });
    }
  }
  return merged;
}

export function accumulateActiveTheoryTime(
  existing: TheoryTimeRecord | undefined,
  interval: ActiveTimeInterval,
  topicId: string,
  nowIso: string = new Date().toISOString(),
): TheoryTimeRecord {
  const baseIntervals = existing?.intervals ?? [];
  if (
    !Number.isFinite(interval.startMs) ||
    !Number.isFinite(interval.endMs) ||
    interval.endMs <= interval.startMs
  ) {
    return (
      existing ?? {
        topicId,
        totalActiveSeconds: 0,
        intervals: [],
        updatedAt: nowIso,
      }
    );
  }
  const merged = mergeTimeIntervals([...baseIntervals, interval]);
  const totalMs = merged.reduce((sum, iv) => sum + (iv.endMs - iv.startMs), 0);
  return {
    topicId,
    totalActiveSeconds: Math.round(totalMs / 1000),
    intervals: merged.slice(-200),
    updatedAt: nowIso,
  };
}

export function formatActiveDuration(totalSeconds: number): string {
  const safe = Math.max(0, Math.round(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  if (mins >= 60) {
    const hrs = Math.floor(mins / 60);
    const remMins = mins % 60;
    return `${hrs}h ${remMins}m`;
  }
  if (mins > 0) return `${mins}m ${secs}s`;
  return `${secs}s`;
}
