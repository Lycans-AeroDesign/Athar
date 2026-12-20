import { useTranslations } from "next-intl";

import type { CourseDifficulty } from "@/lib/api/types";

// Rough severity ramp: success (green) -> warning (amber) ->
// error (red). Amber is the same one CourseStatusPill uses for "in review".
const DIFFICULTY_CLASSES: Record<CourseDifficulty, string> = {
  BEGINNER: "bg-success-container text-on-success-container",
  INTERMEDIATE: "bg-warning-container text-on-warning-container",
  ADVANCED: "bg-error-container text-on-error-container",
};

export function DifficultyPill({ difficulty }: { difficulty: CourseDifficulty }) {
  const t = useTranslations("training.difficulty");

  return (
    <span
      className={`inline-flex items-center font-label-caps text-label-caps rounded-full px-2.5 py-1 ${DIFFICULTY_CLASSES[difficulty]}`}
    >
      {t(difficulty)}
    </span>
  );
}
