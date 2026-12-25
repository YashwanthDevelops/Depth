import practiceCurriculum from "./practice-curriculum.json";
import type { PracticeCurriculum, TopicDetail } from "./types";

const curriculum = practiceCurriculum as PracticeCurriculum;

export function loadPracticeCurriculum(): PracticeCurriculum {
  return curriculum;
}

export function loadArraysTopic(): TopicDetail {
  const topic = curriculum.topics.find((candidate) => candidate.number === 1);
  if (!topic) throw new Error("Topic #1 was not found in practice curriculum.");
  return topic;
}
