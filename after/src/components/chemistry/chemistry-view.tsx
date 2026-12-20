"use client";

import * as React from "react";
import { Sparkles } from "lucide-react";
import { toast } from "sonner";
import { ChoiceChip } from "@/components/ui/chip";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/feedback";
import { Page, PageHeader } from "@/components/ui/page";
import { useMe } from "@/components/app/auth-provider";
import { useQuery } from "@/components/app/use-rpc";
import { AnswersList } from "@/components/chemistry/answers-list";
import { ChemistryExplainer } from "@/components/chemistry/explainer";
import { QuestionCard } from "@/components/chemistry/question-card";
import {
  MAX_ON_PROFILE, type AnswerActions, type AnswerMap, type ChemistryData,
} from "@/components/chemistry/chemistry-types";
import { CHEMISTRY_CATEGORIES } from "@/lib/constants";
import { supabaseBrowser } from "@/lib/supabase/client";
import { cn, errorMessage } from "@/lib/utils";
import type { ChemistryAnswer, ChemistryQuestion } from "@/lib/types";

type View = "questions" | "answers";
const ADVANCE_MS = 650;

const CATEGORY_ORDER: Record<string, number> = Object.fromEntries(CHEMISTRY_CATEGORIES.map((c, i) => [c.value, i]));

async function loadChemistry(userId: string): Promise<ChemistryData> {
  const supabase = supabaseBrowser();
  const [q, a] = await Promise.all([
    supabase.from("chemistry_questions").select("id, category, question, options, starter").eq("active", true).order("id"),
    supabase.from("chemistry_answers").select("question_id, option_index, show_on_profile").eq("user_id", userId),
  ]);
  if (q.error) throw q.error;
  if (a.error) throw a.error;
  const questions = ((q.data ?? []) as ChemistryQuestion[])
    .filter((item) => Array.isArray(item.options) && item.options.length > 0)
    .sort((x, y) => (CATEGORY_ORDER[x.category] ?? 99) - (CATEGORY_ORDER[y.category] ?? 99) || x.id - y.id);
  const answers: AnswerMap = {};
  for (const row of (a.data ?? []) as ChemistryAnswer[]) answers[row.question_id] = row;
  return { questions, answers };
}

export function ChemistryView() {
  const { user } = useMe();
  const { data, error, reload, setData } = useQuery<ChemistryData>(`chemistry:${user.id}`, () => loadChemistry(user.id));

  const [view, setView] = React.useState<View>("questions");
  const [category, setCategory] = React.useState<string | null>(null);
  /** Position in the current category. Null means "the first question not answered yet". */
  const [cursor, setCursor] = React.useState<number | null>(null);
  const advanceTimer = React.useRef<number | null>(null);

  const cancelAdvance = React.useCallback(() => {
    if (advanceTimer.current !== null) {
      window.clearTimeout(advanceTimer.current);
      advanceTimer.current = null;
    }
  }, []);
  React.useEffect(() => cancelAdvance, [cancelAdvance]);

  const questions = React.useMemo(() => data?.questions ?? [], [data]);
  const answers = React.useMemo<AnswerMap>(() => data?.answers ?? {}, [data]);
  const inCategory = React.useMemo(
    () => (category ? questions.filter((q) => q.category === category) : questions),
    [questions, category],
  );

  const firstOpen = inCategory.findIndex((q) => !answers[q.id]);
  const index = Math.min(cursor ?? (firstOpen === -1 ? 0 : firstOpen), Math.max(inCategory.length - 1, 0));

  const answeredTotal = questions.filter((q) => answers[q.id]).length;
  const answeredHere = inCategory.filter((q) => answers[q.id]).length;
  const shownCount = questions.filter((q) => answers[q.id]?.show_on_profile).length;
  const capReached = shownCount >= MAX_ON_PROFILE;

  function putAnswer(questionId: number, value: ChemistryAnswer | undefined) {
    setData((prev) => {
      if (!prev) return prev;
      const next = { ...prev.answers };
      if (value) next[questionId] = value;
      else delete next[questionId];
      return { ...prev, answers: next };
    });
  }

  function move(next: number) {
    cancelAdvance();
    setCursor(Math.max(0, Math.min(next, inCategory.length - 1)));
  }

  function pickCategory(next: string | null) {
    cancelAdvance();
    setCategory(next);
    setCursor(null);
  }

  /** After a choice, pause on it for a beat, then move to the next question still open. */
  function scheduleAdvance(from: number, justAnswered: number) {
    cancelAdvance();
    const open = (i: number) => {
      const q = inCategory[i];
      return q !== undefined && q.id !== justAnswered && !answers[q.id];
    };
    let target = -1;
    for (let step = 1; step < inCategory.length; step += 1) {
      const i = (from + step) % inCategory.length;
      if (open(i)) {
        target = i;
        break;
      }
    }
    if (target === -1) return;
    advanceTimer.current = window.setTimeout(() => {
      advanceTimer.current = null;
      setCursor(target);
    }, ADVANCE_MS);
  }

  const actions: AnswerActions = {
    choose(question, optionIndex) {
      const before = answers[question.id];
      const at = inCategory.findIndex((q) => q.id === question.id);
      if (at !== -1) {
        setCursor(at);
        scheduleAdvance(at, question.id);
      }
      if (before?.option_index === optionIndex) return;
      putAnswer(question.id, {
        question_id: question.id,
        option_index: optionIndex,
        show_on_profile: before?.show_on_profile ?? false,
      });
      void (async () => {
        try {
          const table = () => supabaseBrowser().from("chemistry_answers");
          const update = () =>
            table().update({ option_index: optionIndex }).eq("user_id", user.id).eq("question_id", question.id);
          if (before) {
            const { error: updateError } = await update();
            if (updateError) throw updateError;
          } else {
            const { error: insertError } = await table().insert({
              user_id: user.id, question_id: question.id, option_index: optionIndex,
            });
            // Already answered somewhere else (another tab or device): change that answer instead.
            if (insertError?.code === "23505") {
              const { error: updateError } = await update();
              if (updateError) throw updateError;
            } else if (insertError) {
              throw insertError;
            }
          }
        } catch (err) {
          putAnswer(question.id, before);
          cancelAdvance();
          if (at !== -1) setCursor(at);
          toast.error(errorMessage(err));
        }
      })();
    },

    setShown(question, value) {
      const before = answers[question.id];
      if (!before || before.show_on_profile === value) return;
      if (value && capReached) {
        toast.message(`You can show up to ${MAX_ON_PROFILE} answers on your profile. Hide one first.`);
        return;
      }
      putAnswer(question.id, { ...before, show_on_profile: value });
      void (async () => {
        try {
          const { error: updateError } = await supabaseBrowser()
            .from("chemistry_answers")
            .update({ show_on_profile: value })
            .eq("user_id", user.id)
            .eq("question_id", question.id);
          if (updateError) throw updateError;
        } catch (err) {
          setData((prev) => {
            const current = prev?.answers[question.id];
            if (!prev || !current) return prev;
            return { ...prev, answers: { ...prev.answers, [question.id]: { ...current, show_on_profile: before.show_on_profile } } };
          });
          toast.error(errorMessage(err));
        }
      })();
    },

    remove(question) {
      const before = answers[question.id];
      if (!before) return;
      cancelAdvance();
      const at = inCategory.findIndex((q) => q.id === question.id);
      if (view === "questions" && at !== -1) setCursor(at);
      putAnswer(question.id, undefined);
      void (async () => {
        try {
          const { error: deleteError } = await supabaseBrowser()
            .from("chemistry_answers")
            .delete()
            .eq("user_id", user.id)
            .eq("question_id", question.id);
          if (deleteError) throw deleteError;
          toast.success("Answer removed");
        } catch (err) {
          putAnswer(question.id, before);
          toast.error(errorMessage(err));
        }
      })();
    },
  };

  function changeAnswer(question: ChemistryQuestion) {
    cancelAdvance();
    setCategory(question.category);
    setCursor(questions.filter((q) => q.category === question.category).findIndex((q) => q.id === question.id));
    setView("questions");
  }

  const categories = CHEMISTRY_CATEGORIES.map((c) => {
    const list = questions.filter((q) => q.category === c.value);
    return { ...c, total: list.length, answered: list.filter((q) => answers[q.id]).length };
  }).filter((c) => c.total > 0);
  const categoryLabel = categories.find((c) => c.value === category)?.label ?? null;

  return (
    <Page>
      <PageHeader
        title="Chemistry"
        lede="Small questions with no right answers. They help you find common ground with someone, and give you both something to talk about."
      />

      {error ? (
        <ErrorState message={error} onRetry={() => void reload()} />
      ) : !data ? (
        <div>
          <span className="sr-only" role="status">Loading questions</span>
          <Skeleton className="h-4 w-48 rounded-full" />
          <div className="mt-5 flex gap-2">
            <Skeleton className="h-11 w-16 rounded-full" />
            <Skeleton className="h-11 w-28 rounded-full" />
            <Skeleton className="h-11 w-24 rounded-full" />
          </div>
          <Skeleton className="mt-5 h-[26rem] rounded-card" />
        </div>
      ) : questions.length === 0 ? (
        <EmptyState icon={<Sparkles className="size-6" aria-hidden />} title="No questions yet">
          <p>There is nothing to answer right now. New questions appear here when they are added.</p>
        </EmptyState>
      ) : (
        <div className="space-y-6">
          <div>
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <p className="text-ink-soft">
                <span className="font-medium text-ink">{answeredTotal} of {questions.length}</span> answered
              </p>
              <p className="text-ink-soft">
                {shownCount} of {MAX_ON_PROFILE} shown on your profile
              </p>
            </div>
            <div aria-hidden className="mt-2 h-1 overflow-hidden rounded-full bg-line">
              <div
                className="h-full rounded-full bg-wine transition-[width] duration-500"
                style={{ width: `${(answeredTotal / questions.length) * 100}%` }}
              />
            </div>
          </div>

          <div role="group" aria-label="View" className="grid grid-cols-2 rounded-full border border-line bg-paper p-1">
            {([["questions", "Questions"], ["answers", `My answers (${answeredTotal})`]] as const).map(([value, label]) => (
              <button
                key={value}
                type="button"
                aria-pressed={view === value}
                onClick={() => {
                  cancelAdvance();
                  setView(value);
                }}
                className={cn(
                  "min-h-11 rounded-full px-4 text-sm font-medium transition-colors",
                  view === value ? "bg-ink text-paper" : "text-ink-soft hover:text-ink",
                )}
              >
                {label}
              </button>
            ))}
          </div>

          {view === "questions" ? (
            <div>
              <div role="group" aria-label="Category" className="no-scrollbar -mx-5 flex gap-2 overflow-x-auto px-5 pb-1 sm:-mx-8 sm:px-8">
                <ChoiceChip selected={category === null} onClick={() => pickCategory(null)} className="shrink-0">
                  All
                </ChoiceChip>
                {categories.map((c) => (
                  <ChoiceChip
                    key={c.value}
                    selected={category === c.value}
                    onClick={() => pickCategory(c.value)}
                    className="shrink-0 gap-2"
                  >
                    {c.label}
                    <span aria-hidden className={cn("text-xs tabular-nums", category === c.value ? "text-paper/75" : "text-ink-faint")}>
                      {c.answered}/{c.total}
                    </span>
                    <span className="sr-only">, {c.answered} of {c.total} answered</span>
                  </ChoiceChip>
                ))}
              </div>

              <p className="mb-3 mt-4 text-sm text-ink-soft" aria-live="polite">
                {categoryLabel ?? "All questions"}: {answeredHere} of {inCategory.length} answered
                {answeredHere === inCategory.length
                  ? category
                    ? ". That is every question here. Try another category, or change an answer."
                    : ". That is every question. You can change any answer."
                  : ""}
              </p>

              <QuestionCard
                questions={inCategory}
                index={index}
                answers={answers}
                shownCount={shownCount}
                capReached={capReached}
                actions={actions}
                onMove={move}
              />
            </div>
          ) : (
            <AnswersList
              questions={questions}
              answers={answers}
              shownCount={shownCount}
              capReached={capReached}
              actions={actions}
              onChange={changeAnswer}
              onStart={() => setView("questions")}
            />
          )}

          <ChemistryExplainer userId={user.id} />
        </div>
      )}
    </Page>
  );
}
