"use client";

import { ArrowLeft, ArrowRight, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SwitchRow } from "@/components/ui/switch";
import { CHEMISTRY_CATEGORIES, labelFor } from "@/lib/constants";
import { cn } from "@/lib/utils";
import type { ChemistryAnswer, ChemistryQuestion } from "@/lib/types";
import { capHint, type AnswerActions, type AnswerMap } from "@/components/chemistry/chemistry-types";

interface QuestionCardProps {
  questions: ChemistryQuestion[];
  index: number;
  answers: AnswerMap;
  shownCount: number;
  capReached: boolean;
  actions: AnswerActions;
  onMove: (index: number) => void;
}

/** One question at a time: large options, then where the answer is shown. */
export function QuestionCard({ questions, index, answers, shownCount, capReached, actions, onMove }: QuestionCardProps) {
  const question = questions[index];
  if (!question) return null;
  const answer: ChemistryAnswer | undefined = answers[question.id];
  const titleId = `chemistry-question-${question.id}`;
  const blocked = capReached && !answer?.show_on_profile;

  return (
    <div className="rounded-card border border-line/70 bg-paper p-5 shadow-card sm:p-8">
      <div aria-hidden className="flex gap-1">
        {questions.map((q, i) => (
          <span
            key={q.id}
            className={cn(
              "h-1 min-w-0 flex-1 rounded-full transition-colors",
              i === index ? "bg-wine" : answers[q.id] ? "bg-wine/35" : "bg-line",
            )}
          />
        ))}
      </div>

      {/* Keyed so each question fades in as its own moment. */}
      <div key={question.id} className="animate-fade">
        <p className="mt-5 text-[0.72rem] font-medium uppercase tracking-[0.16em] text-wine">
          {labelFor(CHEMISTRY_CATEGORIES, question.category)}
          <span className="ml-2 font-normal normal-case tracking-normal text-ink-faint">
            Question {index + 1} of {questions.length}
          </span>
        </p>
        <h2 id={titleId} className="mt-2 text-[1.75rem] sm:text-[2.1rem]">{question.question}</h2>

        <div role="group" aria-labelledby={titleId} className="mt-6 grid gap-2.5">
          {question.options.map((option, i) => {
            const selected = answer?.option_index === i;
            return (
              <button
                key={i}
                type="button"
                aria-pressed={selected}
                onClick={() => actions.choose(question, i)}
                className={cn(
                  "flex min-h-14 w-full items-center justify-between gap-3 rounded-control border px-5 py-3 text-left text-[1.02rem] transition-colors active:scale-[0.99]",
                  selected
                    ? "border-wine bg-blush/60 font-medium text-wine-deep"
                    : "border-line bg-ivory/60 text-ink hover:border-ink-faint",
                )}
              >
                <span className="min-w-0 break-words">{option}</span>
                <span
                  aria-hidden
                  className={cn(
                    "grid size-6 shrink-0 place-items-center rounded-full border",
                    selected ? "border-wine bg-wine text-paper" : "border-line",
                  )}
                >
                  {selected ? <Check className="size-3.5" /> : null}
                </span>
              </button>
            );
          })}
        </div>

        <div className="mt-4 min-h-[4.5rem]">
          {answer ? (
            <div className="border-t border-line/70">
              <SwitchRow
                id={`chemistry-show-${question.id}`}
                label="Show on my profile"
                hint={
                  blocked
                    ? capHint(shownCount)
                    : answer.show_on_profile
                      ? "Anyone who can see your profile sees this answer."
                      : "Kept private. Only someone who picked the same answer learns that you share it."
                }
                checked={answer.show_on_profile}
                disabled={blocked}
                onCheckedChange={(value) => actions.setShown(question, value)}
              />
            </div>
          ) : (
            <p className="pt-3 text-sm text-ink-faint">Pick whichever is closest. Your choice saves straight away and you can change it later.</p>
          )}
        </div>
      </div>

      <div className="mt-3 flex items-center justify-between gap-2">
        <Button variant="ghost" size="sm" className="-ml-3 h-11" disabled={index === 0} onClick={() => onMove(index - 1)}>
          <ArrowLeft className="size-4" aria-hidden /> Previous
        </Button>
        {answer ? (
          <Button variant="quiet" size="sm" className="h-11" onClick={() => actions.remove(question)}>
            Clear answer
          </Button>
        ) : null}
        <Button
          variant="ghost"
          size="sm"
          className="-mr-3 h-11"
          disabled={index >= questions.length - 1}
          onClick={() => onMove(index + 1)}
        >
          {answer ? "Next" : "Skip"} <ArrowRight className="size-4" aria-hidden />
        </Button>
      </div>
    </div>
  );
}
