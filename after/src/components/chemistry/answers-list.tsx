"use client";

import { MessageCircleQuestion } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/feedback";
import { SwitchRow } from "@/components/ui/switch";
import { CHEMISTRY_CATEGORIES } from "@/lib/constants";
import type { ChemistryQuestion } from "@/lib/types";
import { capHint, type AnswerActions, type AnswerMap } from "@/components/chemistry/chemistry-types";

interface AnswersListProps {
  questions: ChemistryQuestion[];
  answers: AnswerMap;
  shownCount: number;
  capReached: boolean;
  actions: AnswerActions;
  onChange: (question: ChemistryQuestion) => void;
  onStart: () => void;
}

/** Everything the person has answered, grouped by category. */
export function AnswersList({ questions, answers, shownCount, capReached, actions, onChange, onStart }: AnswersListProps) {
  const answered = questions.filter((q) => answers[q.id]);
  if (answered.length === 0) {
    return (
      <EmptyState
        icon={<MessageCircleQuestion className="size-6" aria-hidden />}
        title="Nothing answered yet"
        action={<Button onClick={onStart}>Answer a question</Button>}
      >
        <p>Your answers collect here, where you can change them, remove them or choose which to show.</p>
      </EmptyState>
    );
  }

  const groups = CHEMISTRY_CATEGORIES.map((c) => ({
    ...c,
    items: answered.filter((q) => q.category === c.value),
  })).filter((g) => g.items.length > 0);

  return (
    <div className="space-y-8">
      {groups.map((group) => (
        <section key={group.value} aria-labelledby={`chemistry-answers-${group.value}`}>
          <h2 id={`chemistry-answers-${group.value}`} className="text-[0.72rem] font-medium uppercase tracking-[0.16em] text-wine font-sans">
            {group.label}
          </h2>
          <ul className="mt-3 space-y-3">
            {group.items.map((q) => {
              const answer = answers[q.id];
              if (!answer) return null;
              const blocked = capReached && !answer.show_on_profile;
              return (
                <li key={q.id} className="rounded-card border border-line/70 bg-paper px-5 pb-2 pt-5 sm:px-6">
                  <p className="text-sm text-ink-soft">{q.question}</p>
                  <p className="display mt-1 break-words text-[1.35rem] leading-snug">{q.options[answer.option_index] ?? "Answer unavailable"}</p>
                  <div className="-ml-3 mt-2 flex gap-1">
                    <Button variant="ghost" size="sm" className="h-11 px-3" onClick={() => onChange(q)}>
                      Change<span className="sr-only">: {q.question}</span>
                    </Button>
                    <Button variant="ghost" size="sm" className="h-11 px-3 text-danger" onClick={() => actions.remove(q)}>
                      Remove<span className="sr-only">: {q.question}</span>
                    </Button>
                  </div>
                  <div className="mt-1 border-t border-line/70">
                    <SwitchRow
                      id={`chemistry-list-show-${q.id}`}
                      label="Show on my profile"
                      hint={blocked ? capHint(shownCount) : undefined}
                      checked={answer.show_on_profile}
                      disabled={blocked}
                      onCheckedChange={(value) => actions.setShown(q, value)}
                    />
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
