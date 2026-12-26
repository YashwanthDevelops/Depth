import type { JavaTemplateOverride, JavaTemplateVersion } from "./types";

export interface JavaTemplateCategory {
  id: string;
  label: string;
}

export const JAVA_TEMPLATE_CATEGORIES: readonly JavaTemplateCategory[] = [
  { id: "arrays", label: "Arrays" },
  { id: "strings", label: "Strings" },
  { id: "two_pointers", label: "Two Pointers" },
  { id: "windows", label: "Sliding Window" },
  { id: "binary_search", label: "Binary Search" },
  { id: "linked_lists", label: "Linked Lists" },
  { id: "stacks", label: "Stacks" },
  { id: "queues", label: "Queues & Deques" },
  { id: "trees", label: "Trees" },
  { id: "graphs", label: "Graphs" },
  { id: "disjoint_sets", label: "Disjoint Sets" },
  { id: "backtracking", label: "Backtracking" },
  { id: "dp", label: "Dynamic Programming" },
  { id: "heaps", label: "Heaps" },
  { id: "tries", label: "Tries" },
  { id: "bits", label: "Bit Manipulation" },
  { id: "collections", label: "Java Collections" },
] as const;

export interface StarterJavaTemplate {
  id: string;
  title: string;
  category: string;
  topicIds: readonly string[];
  useCases: string;
  timeComplexity: string;
  spaceComplexity: string;
  pitfalls: string;
  code: string;
}

export interface ResolvedJavaTemplate {
  id: string;
  title: string;
  category: string;
  topicIds: string[];
  useCases: string;
  timeComplexity: string;
  spaceComplexity: string;
  pitfalls: string;
  code: string;
  starterCode?: string;
  isCustomized: boolean;
  isCustom: boolean;
  revision: number;
  updatedAt?: string;
}

export const STARTER_JAVA_TEMPLATES: readonly StarterJavaTemplate[] = [
  {
    id: "tpl-arrays-prefix-sum",
    title: "Prefix Sum & Range Query",
    category: "arrays",
    topicIds: ["topic-1", "topic-7"],
    useCases: "Answer repeated subarray sum queries and count subarrays summing to target k.",
    timeComplexity: "O(n) build, O(1) query",
    spaceComplexity: "O(n)",
    pitfalls: "Use long[] to avoid overflow; pad with length n + 1 so prefix[0] = 0.",
    code: `class PrefixSum {
    private final long[] prefix;

    public PrefixSum(int[] nums) {
        prefix = new long[nums.length + 1];
        for (int i = 0; i < nums.length; i++) {
            prefix[i + 1] = prefix[i] + nums[i];
        }
    }

    // Inclusive range [left, right]
    public long rangeSum(int left, int right) {
        return prefix[right + 1] - prefix[left];
    }
}`,
  },
  {
    id: "tpl-strings-freq",
    title: "ASCII Frequency & StringBuilder",
    category: "strings",
    topicIds: ["topic-2", "topic-3"],
    useCases: "Check anagrams, count character frequencies, and build strings without O(n^2) concatenation.",
    timeComplexity: "O(n)",
    spaceComplexity: "O(1) for fixed alphabet",
    pitfalls: "Validate character range before indexing c - 'a'; compare strings with .equals(), not ==.",
    code: `class StringHelpers {
    public boolean isAnagram(String a, String b) {
        if (a.length() != b.length()) return false;
        int[] freq = new int[26];
        for (int i = 0; i < a.length(); i++) {
            freq[a.charAt(i) - 'a']++;
            freq[b.charAt(i) - 'a']--;
        }
        for (int count : freq) {
            if (count != 0) return false;
        }
        return true;
    }

    public String reverseWords(String[] words) {
        StringBuilder sb = new StringBuilder();
        for (int i = words.length - 1; i >= 0; i--) {
            if (sb.length() > 0) sb.append(' ');
            sb.append(words[i]);
        }
        return sb.toString();
    }
}`,
  },
  {
    id: "tpl-two-pointers-converge",
    title: "Converging Two Pointers",
    category: "two_pointers",
    topicIds: ["topic-5"],
    useCases: "Find pairs/triplets in sorted arrays, check palindromes, or maximize container area.",
    timeComplexity: "O(n)",
    spaceComplexity: "O(1)",
    pitfalls: "Input must be sorted for sum comparisons; skip duplicate values carefully when enumerating unique tuples.",
    code: `class TwoPointers {
    public int[] twoSumSorted(int[] nums, int target) {
        int left = 0;
        int right = nums.length - 1;
        while (left < right) {
            int sum = nums[left] + nums[right];
            if (sum == target) {
                return new int[]{left, right};
            } else if (sum < target) {
                left++;
            } else {
                right--;
            }
        }
        return new int[]{-1, -1};
    }
}`,
  },
  {
    id: "tpl-window-variable",
    title: "Variable Sliding Window",
    category: "windows",
    topicIds: ["topic-6"],
    useCases: "Find longest/shortest contiguous subarray or substring satisfying a monotonic constraint.",
    timeComplexity: "O(n)",
    spaceComplexity: "O(k)",
    pitfalls: "Only valid when shrinking restores monotonicity; window length is right - left + 1.",
    code: `class SlidingWindow {
    public int longestAtMostKDistinct(String s, int k) {
        int[] freq = new int[128];
        int left = 0;
        int distinct = 0;
        int best = 0;

        for (int right = 0; right < s.length(); right++) {
            char in = s.charAt(right);
            if (freq[in]++ == 0) distinct++;

            while (distinct > k) {
                char out = s.charAt(left++);
                if (--freq[out] == 0) distinct--;
            }
            best = Math.max(best, right - left + 1);
        }
        return best;
    }
}`,
  },
  {
    id: "tpl-binary-search-lower",
    title: "Binary Search (Lower Bound & Answer)",
    category: "binary_search",
    topicIds: ["topic-8"],
    useCases: "Find the first index >= target or the minimum feasible value over a monotonic predicate.",
    timeComplexity: "O(log n)",
    spaceComplexity: "O(1)",
    pitfalls: "Avoid (lo + hi) / 2 overflow; keep half-open [lo, hi) bounds consistent to prevent infinite loops.",
    code: `class BinarySearch {
    // First index where nums[i] >= target (returns nums.length if none)
    public int lowerBound(int[] nums, int target) {
        int lo = 0;
        int hi = nums.length;
        while (lo < hi) {
            int mid = lo + (hi - lo) / 2;
            if (nums[mid] < target) {
                lo = mid + 1;
            } else {
                hi = mid;
            }
        }
        return lo;
    }
}`,
  },
  {
    id: "tpl-linked-list-ops",
    title: "Linked List Reverse & Cycle",
    category: "linked_lists",
    topicIds: ["topic-15"],
    useCases: "Reverse lists in place, find middle node, detect cycles, and simplify head deletions with a dummy node.",
    timeComplexity: "O(n)",
    spaceComplexity: "O(1)",
    pitfalls: "Save curr.next before rewiring; guard slow/fast against null.next.",
    code: `class LinkedListOps {
    static class ListNode {
        int val;
        ListNode next;
        ListNode(int val, ListNode next) { this.val = val; this.next = next; }
    }

    public ListNode reverse(ListNode head) {
        ListNode prev = null;
        ListNode curr = head;
        while (curr != null) {
            ListNode next = curr.next;
            curr.next = prev;
            prev = curr;
            curr = next;
        }
        return prev;
    }

    public boolean hasCycle(ListNode head) {
        ListNode slow = head, fast = head;
        while (fast != null && fast.next != null) {
            slow = slow.next;
            fast = fast.next.next;
            if (slow == fast) return true;
        }
        return false;
    }
}`,
  },
  {
    id: "tpl-stack-monotonic",
    title: "Monotonic Stack (Next Greater)",
    category: "stacks",
    topicIds: ["topic-16"],
    useCases: "Next greater/smaller element, daily temperatures, largest rectangle in histogram.",
    timeComplexity: "O(n)",
    spaceComplexity: "O(n)",
    pitfalls: "Store indices instead of values; use ArrayDeque rather than legacy Stack.",
    code: `import java.util.ArrayDeque;
import java.util.Arrays;
import java.util.Deque;

class MonotonicStack {
    public int[] nextGreater(int[] nums) {
        int n = nums.length;
        int[] ans = new int[n];
        Arrays.fill(ans, -1);
        Deque<Integer> stack = new ArrayDeque<>();

        for (int i = 0; i < n; i++) {
            while (!stack.isEmpty() && nums[i] > nums[stack.peek()]) {
                ans[stack.pop()] = nums[i];
            }
            stack.push(i);
        }
        return ans;
    }
}`,
  },
  {
    id: "tpl-queue-monotonic-deque",
    title: "Monotonic Deque (Window Max)",
    category: "queues",
    topicIds: ["topic-17", "topic-6"],
    useCases: "Sliding window maximum/minimum and fixed-window queue tracking.",
    timeComplexity: "O(n)",
    spaceComplexity: "O(k)",
    pitfalls: "Expire out-of-range indices from the front before reading peekFirst().",
    code: `import java.util.ArrayDeque;
import java.util.Deque;

class MonotonicDeque {
    public int[] maxSlidingWindow(int[] nums, int k) {
        int n = nums.length;
        int[] out = new int[n - k + 1];
        Deque<Integer> dq = new ArrayDeque<>();

        for (int i = 0; i < n; i++) {
            if (!dq.isEmpty() && dq.peekFirst() <= i - k) {
                dq.pollFirst();
            }
            while (!dq.isEmpty() && nums[dq.peekLast()] <= nums[i]) {
                dq.pollLast();
            }
            dq.offerLast(i);
            if (i >= k - 1) {
                out[i - k + 1] = nums[dq.peekFirst()];
            }
        }
        return out;
    }
}`,
  },
  {
    id: "tpl-tree-dfs-bfs",
    title: "Binary Tree DFS & Level-Order BFS",
    category: "trees",
    topicIds: ["topic-20", "topic-21"],
    useCases: "Subtree aggregations, height/diameter, path sums, and level-by-level traversal.",
    timeComplexity: "O(n)",
    spaceComplexity: "O(h) DFS, O(w) BFS",
    pitfalls: "Capture queue.size() before each BFS level loop; handle null root immediately.",
    code: `import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Deque;
import java.util.List;

class TreeTraversal {
    static class TreeNode {
        int val;
        TreeNode left, right;
        TreeNode(int val) { this.val = val; }
    }

    public List<List<Integer>> levelOrder(TreeNode root) {
        List<List<Integer>> levels = new ArrayList<>();
        if (root == null) return levels;
        Deque<TreeNode> queue = new ArrayDeque<>();
        queue.offer(root);

        while (!queue.isEmpty()) {
            int size = queue.size();
            List<Integer> level = new ArrayList<>(size);
            for (int i = 0; i < size; i++) {
                TreeNode node = queue.poll();
                level.add(node.val);
                if (node.left != null) queue.offer(node.left);
                if (node.right != null) queue.offer(node.right);
            }
            levels.add(level);
        }
        return levels;
    }
}`,
  },
  {
    id: "tpl-graph-dijkstra",
    title: "Graph Dijkstra Shortest Path",
    category: "graphs",
    topicIds: ["topic-23"],
    useCases: "Single-source shortest paths on graphs with non-negative edge weights.",
    timeComplexity: "O((V + E) log V)",
    spaceComplexity: "O(V + E)",
    pitfalls: "Skip stale heap entries where d > dist[u]; never use Dijkstra with negative edges.",
    code: `import java.util.Arrays;
import java.util.Comparator;
import java.util.List;
import java.util.PriorityQueue;

class Dijkstra {
    public long[] shortestPaths(int n, List<List<int[]>> graph, int src) {
        long[] dist = new long[n];
        Arrays.fill(dist, Long.MAX_VALUE / 4);
        dist[src] = 0;

        PriorityQueue<long[]> pq = new PriorityQueue<>(Comparator.comparingLong(a -> a[0]));
        pq.offer(new long[]{0, src});

        while (!pq.isEmpty()) {
            long[] cur = pq.poll();
            long d = cur[0];
            int u = (int) cur[1];
            if (d > dist[u]) continue;

            for (int[] edge : graph.get(u)) {
                int v = edge[0];
                long nd = d + edge[1];
                if (nd < dist[v]) {
                    dist[v] = nd;
                    pq.offer(new long[]{nd, v});
                }
            }
        }
        return dist;
    }
}`,
  },
  {
    id: "tpl-dsu-union-find",
    title: "Disjoint Set Union (Union-Find)",
    category: "disjoint_sets",
    topicIds: ["topic-24"],
    useCases: "Dynamic connected components, Kruskal's MST, redundant edge detection.",
    timeComplexity: "O(alpha(n)) amortized",
    spaceComplexity: "O(n)",
    pitfalls: "Decrement components only when uniting two distinct roots; always compare find(a) == find(b).",
    code: `class DSU {
    private final int[] parent;
    private final int[] size;
    private int components;

    public DSU(int n) {
        parent = new int[n];
        size = new int[n];
        components = n;
        for (int i = 0; i < n; i++) {
            parent[i] = i;
            size[i] = 1;
        }
    }

    public int find(int x) {
        if (parent[x] != x) {
            parent[x] = find(parent[x]);
        }
        return parent[x];
    }

    public boolean union(int a, int b) {
        int ra = find(a);
        int rb = find(b);
        if (ra == rb) return false;
        if (size[ra] < size[rb]) {
            int tmp = ra; ra = rb; rb = tmp;
        }
        parent[rb] = ra;
        size[ra] += size[rb];
        components--;
        return true;
    }

    public int getComponents() {
        return components;
    }
}`,
  },
  {
    id: "tpl-backtracking-subsets",
    title: "Backtracking Choose / Recurse / Undo",
    category: "backtracking",
    topicIds: ["topic-14"],
    useCases: "Generate subsets, combinations, permutations, and constraint-satisfaction solutions.",
    timeComplexity: "O(n * 2^n) for subsets",
    spaceComplexity: "O(n) recursion stack",
    pitfalls: "Snapshot with new ArrayList<>(path) when recording; always undo the choice after returning.",
    code: `import java.util.ArrayList;
import java.util.List;

class Backtracking {
    public List<List<Integer>> subsets(int[] nums) {
        List<List<Integer>> res = new ArrayList<>();
        dfs(0, nums, new ArrayList<>(), res);
        return res;
    }

    private void dfs(int start, int[] nums, List<Integer> path, List<List<Integer>> res) {
        res.add(new ArrayList<>(path));
        for (int i = start; i < nums.length; i++) {
            path.add(nums[i]);
            dfs(i + 1, nums, path, res);
            path.remove(path.size() - 1);
        }
    }
}`,
  },
  {
    id: "tpl-dp-knapsack",
    title: "DP 0/1 Knapsack (1D Space)",
    category: "dp",
    topicIds: ["topic-25"],
    useCases: "Subset sum, partition equal subset sum, bounded capacity optimization.",
    timeComplexity: "O(n * W)",
    spaceComplexity: "O(W)",
    pitfalls: "Iterate capacity backwards for 0/1 knapsack (forwards would reuse the same item).",
    code: `class Knapsack01 {
    public int maxValue(int[] weights, int[] values, int capacity) {
        int[] dp = new int[capacity + 1];
        for (int i = 0; i < weights.length; i++) {
            int w = weights[i];
            int v = values[i];
            for (int c = capacity; c >= w; c--) {
                dp[c] = Math.max(dp[c], dp[c - w] + v);
            }
        }
        return dp[capacity];
    }
}`,
  },
  {
    id: "tpl-heap-topk",
    title: "Top-K Min-Heap",
    category: "heaps",
    topicIds: ["topic-19"],
    useCases: "Find k-th largest element, top k frequent items, streaming bounds.",
    timeComplexity: "O(n log k)",
    spaceComplexity: "O(k)",
    pitfalls: "Use a min-heap of size k to keep the k largest items; avoid (b - a) comparator overflow.",
    code: `import java.util.PriorityQueue;

class TopK {
    public int kthLargest(int[] nums, int k) {
        PriorityQueue<Integer> minHeap = new PriorityQueue<>(k + 1);
        for (int num : nums) {
            minHeap.offer(num);
            if (minHeap.size() > k) {
                minHeap.poll();
            }
        }
        return minHeap.peek();
    }
}`,
  },
  {
    id: "tpl-trie-ascii",
    title: "Prefix Trie (Lowercase ASCII)",
    category: "tries",
    topicIds: ["topic-22"],
    useCases: "Autocomplete, fast prefix lookup, word search II pruning.",
    timeComplexity: "O(L) insert/search",
    spaceComplexity: "O(total chars * 26)",
    pitfalls: "Check node.isWord for exact match vs node != null for prefix match.",
    code: `class Trie {
    static class Node {
        Node[] next = new Node[26];
        boolean isWord;
    }

    private final Node root = new Node();

    public void insert(String word) {
        Node cur = root;
        for (int i = 0; i < word.length(); i++) {
            int idx = word.charAt(i) - 'a';
            if (cur.next[idx] == null) cur.next[idx] = new Node();
            cur = cur.next[idx];
        }
        cur.isWord = true;
    }

    public boolean search(String word) {
        Node node = find(word);
        return node != null && node.isWord;
    }

    public boolean startsWith(String prefix) {
        return find(prefix) != null;
    }

    private Node find(String s) {
        Node cur = root;
        for (int i = 0; i < s.length(); i++) {
            cur = cur.next[s.charAt(i) - 'a'];
            if (cur == null) return null;
        }
        return cur;
    }
}`,
  },
  {
    id: "tpl-bits-common",
    title: "Bit Manipulation Helpers",
    category: "bits",
    topicIds: ["topic-12"],
    useCases: "Count set bits, test powers of two, iterate subsets via bitmasks, XOR cancellation.",
    timeComplexity: "O(1) per op, O(set bits) count",
    spaceComplexity: "O(1)",
    pitfalls: "Parenthesize bitwise ops around ==; use 1L << k for 64-bit masks.",
    code: `class BitOps {
    public boolean isPowerOfTwo(int n) {
        return n > 0 && (n & (n - 1)) == 0;
    }

    public int countSetBits(int n) {
        int count = 0;
        while (n != 0) {
            n &= (n - 1);
            count++;
        }
        return count;
    }

    public boolean hasBit(int mask, int k) {
        return ((mask >> k) & 1) == 1;
    }
}`,
  },
  {
    id: "tpl-collections-cheatsheet",
    title: "Java Collections Quick Idioms",
    category: "collections",
    topicIds: ["topic-3", "topic-4", "topic-16", "topic-17", "topic-19"],
    useCases: "Frequency maps, grouping, ordered TreeMap floor/ceiling queries, ArrayDeque stacks/queues.",
    timeComplexity: "HashMap O(1) avg, TreeMap O(log n)",
    spaceComplexity: "O(n)",
    pitfalls: "Use Integer.compare in comparators; ArrayDeque forbids null elements; avoid HashMap iteration order assumptions.",
    code: `import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Deque;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;

class CollectionIdioms {
    public Map<Integer, Integer> counts(int[] nums) {
        Map<Integer, Integer> freq = new HashMap<>();
        for (int x : nums) {
            freq.merge(x, 1, Integer::sum);
        }
        return freq;
    }

    public Map<Integer, List<Integer>> groupByMod(int[] nums, int k) {
        Map<Integer, List<Integer>> groups = new HashMap<>();
        for (int x : nums) {
            groups.computeIfAbsent(Math.floorMod(x, k), key -> new ArrayList<>()).add(x);
        }
        return groups;
    }

    public void orderedAndDeque() {
        TreeMap<Integer, Integer> tm = new TreeMap<>();
        tm.put(10, 1);
        Integer floor = tm.floorKey(12); // 10

        Deque<Integer> stackOrQueue = new ArrayDeque<>();
        stackOrQueue.offerLast(floor);
        stackOrQueue.pollFirst();
    }
}`,
  },
];

export function resolveJavaTemplates(
  overrides: readonly JavaTemplateOverride[],
): ResolvedJavaTemplate[] {
  const overrideById = new Map(overrides.map((o) => [o.id, o]));
  const result: ResolvedJavaTemplate[] = [];

  for (const starter of STARTER_JAVA_TEMPLATES) {
    const ov = overrideById.get(starter.id);
    if (ov) {
      result.push({
        id: starter.id,
        title: ov.title ?? starter.title,
        category: ov.category ?? starter.category,
        topicIds: ov.topicIds ? [...ov.topicIds] : [...starter.topicIds],
        useCases: ov.useCases ?? starter.useCases,
        timeComplexity: ov.timeComplexity ?? starter.timeComplexity,
        spaceComplexity: ov.spaceComplexity ?? starter.spaceComplexity,
        pitfalls: ov.pitfalls ?? starter.pitfalls,
        code: ov.code,
        starterCode: starter.code,
        isCustomized: true,
        isCustom: false,
        revision: ov.revision,
        updatedAt: ov.updatedAt,
      });
      overrideById.delete(starter.id);
    } else {
      result.push({
        id: starter.id,
        title: starter.title,
        category: starter.category,
        topicIds: [...starter.topicIds],
        useCases: starter.useCases,
        timeComplexity: starter.timeComplexity,
        spaceComplexity: starter.spaceComplexity,
        pitfalls: starter.pitfalls,
        code: starter.code,
        starterCode: starter.code,
        isCustomized: false,
        isCustom: false,
        revision: 1,
      });
    }
  }

  for (const custom of overrideById.values()) {
    result.push({
      id: custom.id,
      title: custom.title ?? "Custom Java Template",
      category: custom.category ?? "collections",
      topicIds: custom.topicIds ? [...custom.topicIds] : [],
      useCases: custom.useCases ?? "Custom imported or user-created Java template.",
      timeComplexity: custom.timeComplexity ?? "—",
      spaceComplexity: custom.spaceComplexity ?? "—",
      pitfalls: custom.pitfalls ?? "",
      code: custom.code,
      isCustomized: true,
      isCustom: true,
      revision: custom.revision,
      updatedAt: custom.updatedAt,
    });
  }

  return result;
}

export function searchJavaTemplates(
  templates: readonly ResolvedJavaTemplate[],
  rawQuery: string,
  category = "all",
): ResolvedJavaTemplate[] {
  const q = rawQuery.trim().toLowerCase();
  return templates.filter((tpl) => {
    if (category !== "all" && tpl.category !== category) return false;
    if (!q) return true;
    const haystack = [
      tpl.title,
      tpl.category,
      tpl.useCases,
      tpl.timeComplexity,
      tpl.spaceComplexity,
      tpl.pitfalls,
      tpl.code,
    ]
      .join("\n")
      .toLowerCase();
    return haystack.includes(q);
  });
}

export function createTemplateVersionSnapshot(
  template: ResolvedJavaTemplate,
  options: { id: string; label?: string; nowIso?: string },
): JavaTemplateVersion {
  return {
    id: options.id,
    templateId: template.id,
    revision: template.revision,
    ...(options.label?.trim() ? { label: options.label.trim() } : {}),
    code: template.code,
    useCases: template.useCases,
    timeComplexity: template.timeComplexity,
    spaceComplexity: template.spaceComplexity,
    pitfalls: template.pitfalls,
    createdAt: options.nowIso ?? new Date().toISOString(),
  };
}

export function exportJavaTemplate(template: ResolvedJavaTemplate): {
  filename: string;
  content: string;
} {
  const safeName = template.title.replace(/[^A-Za-z0-9]+/g, "") || "Template";
  const header = [
    `// Template: ${template.title}`,
    `// Category: ${template.category}`,
    `// Use cases: ${template.useCases}`,
    `// Complexity: Time ${template.timeComplexity} | Space ${template.spaceComplexity}`,
    template.pitfalls ? `// Pitfalls: ${template.pitfalls}` : "",
  ]
    .filter(Boolean)
    .join("\n");
  return {
    filename: `${safeName}.java`,
    content: `${header}\n\n${template.code.trim()}\n`,
  };
}

export function importJavaTemplate(
  filename: string,
  content: string,
  id: string,
  nowIso: string = new Date().toISOString(),
): JavaTemplateOverride {
  const normalized = content.replace(/\r\n/g, "\n").trim();
  const className =
    /\bclass\s+([A-Za-z0-9_]+)/.exec(normalized)?.[1] ??
    filename.replace(/\.java$/i, "").trim();
  return {
    id,
    title: className || "Imported Java Template",
    category: "collections",
    code: normalized,
    useCases: `Imported from ${filename}`,
    timeComplexity: "—",
    spaceComplexity: "—",
    pitfalls: "",
    topicIds: [],
    isCustom: true,
    revision: 1,
    updatedAt: nowIso,
  };
}
