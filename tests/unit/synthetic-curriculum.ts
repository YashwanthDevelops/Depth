import type { PracticeCurriculum, PracticeQuestion } from "@/lib/curriculum/types";

export function makeSyntheticCurriculum(): PracticeCurriculum {
  const mkQ = (
    id: string,
    leetcodeId: number,
    title: string,
    topicId: string,
    topicNumber: number,
    topicTitle: string,
    subtopicId: string,
    subtopicTitle: string,
    difficulty: "Easy" | "Medium" | "Hard",
    practiceNumber: number,
  ): PracticeQuestion => ({
    id,
    leetcodeId,
    title,
    url: `https://example.com/problems/${id}`,
    difficulty,
    topicId,
    topicNumber,
    topicTitle,
    subtopicId,
    subtopicTitle,
    practiceNumber,
    priorReview: false,
  });

  const q1 = mkQ("lc-9001", 9001, "Synthetic Pair Sum", "arrays", 1, "Arrays", "hashing", "Hashing", "Easy", 1);
  const q2 = mkQ("lc-9002", 9002, "Synthetic Window Max", "arrays", 1, "Arrays", "sliding-window", "Sliding Window", "Medium", 2);
  const q3 = mkQ("lc-9003", 9003, "Synthetic Tree Path", "trees", 2, "Trees", "dfs", "DFS", "Hard", 3);

  return {
    topics: [
      {
        id: "arrays",
        number: 1,
        title: "Arrays",
        region: "Foundations",
        questionCount: 2,
        priorReviewCount: 0,
        subtopics: [
          { id: "hashing", topicId: "arrays", title: "Hashing", order: 1, questions: [q1] },
          { id: "sliding-window", topicId: "arrays", title: "Sliding Window", order: 2, questions: [q2] },
        ],
      },
      {
        id: "trees",
        number: 2,
        title: "Trees",
        region: "Foundations",
        questionCount: 1,
        priorReviewCount: 0,
        subtopics: [
          { id: "dfs", topicId: "trees", title: "DFS", order: 1, questions: [q3] },
        ],
      },
    ],
    orderedQuestions: [q1, q2, q3],
    topicCount: 2,
    subtopicCount: 3,
    questionCount: 3,
    priorReviewCount: 0,
  };
}
