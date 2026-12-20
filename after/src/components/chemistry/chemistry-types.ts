import type { ChemistryAnswer, ChemistryQuestion } from "@/lib/types";

export type AnswerMap = Record<number, ChemistryAnswer>;

export interface ChemistryData {
  questions: ChemistryQuestion[];
  answers: AnswerMap;
}

/** How many answers can be shown on a profile at once. */
export const MAX_ON_PROFILE = 6;

export interface AnswerActions {
  choose: (question: ChemistryQuestion, optionIndex: number) => void;
  setShown: (question: ChemistryQuestion, value: boolean) => void;
  remove: (question: ChemistryQuestion) => void;
}

export function capHint(shownCount: number): string {
  return `You are already showing ${shownCount} answers, which is the most a profile holds. Hide one to show this.`;
}
