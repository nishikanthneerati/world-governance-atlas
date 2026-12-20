"use client";

import * as React from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { useMe } from "@/components/app/auth-provider";
import { useQuery } from "@/components/app/use-rpc";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { ErrorState, Skeleton } from "@/components/ui/feedback";
import { Field, FormError, Select, Textarea } from "@/components/ui/field";
import { supabaseBrowser } from "@/lib/supabase/client";
import { errorMessage } from "@/lib/utils";
import type { ProfilePromptRow, Prompt } from "@/lib/types";
import { ensureOk } from "./data";

const SLOTS = [1, 2, 3] as const;
const MAX_ANSWER = 300;

interface PromptData {
  catalog: Prompt[];
  mine: ProfilePromptRow[];
}

async function loadPromptData(userId: string): Promise<PromptData> {
  const supabase = supabaseBrowser();
  const [catalog, mine] = await Promise.all([
    supabase.from("prompts").select("id, text").eq("active", true).order("text"),
    supabase.from("profile_prompts").select("id, prompt_id, answer, position").eq("user_id", userId).order("position"),
  ]);
  ensureOk(catalog);
  ensureOk(mine);
  return { catalog: (catalog.data ?? []) as Prompt[], mine: (mine.data ?? []) as ProfilePromptRow[] };
}

/** Three prompt slots. Each is saved on its own, so there is no separate save button. */
export function PromptsEditor({ onChange }: { onChange?: (count: number) => void }) {
  const { user } = useMe();
  const query = useQuery<PromptData>(`prompts:${user.id}`, () => loadPromptData(user.id));
  const [editing, setEditing] = React.useState<number | null>(null);
  const [removing, setRemoving] = React.useState<ProfilePromptRow | null>(null);
  const [busy, setBusy] = React.useState(false);

  if (query.error && !query.data) {
    return <ErrorState title="Your prompts did not load" message={query.error} onRetry={() => void query.reload()} />;
  }
  if (!query.data) {
    return (
      <div className="space-y-3" role="status" aria-label="Loading your prompts">
        {SLOTS.map((s) => <Skeleton key={s} className="h-20" />)}
      </div>
    );
  }
  const { catalog, mine } = query.data;
  const textFor = (id: number) => catalog.find((p) => p.id === id)?.text ?? "A prompt that is no longer offered";

  async function afterChange() {
    await query.reload();
    const res = await supabaseBrowser().from("profile_prompts").select("id", { count: "exact", head: true }).eq("user_id", user.id);
    if (!res.error) onChange?.(res.count ?? 0);
  }

  async function remove() {
    if (!removing) return;
    setBusy(true);
    try {
      ensureOk(await supabaseBrowser().from("profile_prompts").delete().eq("id", removing.id).eq("user_id", user.id));
      await afterChange();
      toast.success("Prompt removed");
      setRemoving(null);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <ol className="space-y-3">
        {SLOTS.map((slot) => {
          const row = mine.find((m) => m.position === slot);
          if (!row) {
            return (
              <li key={slot}>
                <button
                  type="button"
                  onClick={() => setEditing(slot)}
                  className="flex min-h-16 w-full items-center gap-3 rounded-control border border-dashed border-ink-faint/60 bg-paper px-4 text-left text-ink-soft transition-colors hover:border-wine hover:text-wine"
                >
                  <Plus className="size-5 shrink-0" aria-hidden />
                  <span>Add prompt {slot} of 3</span>
                </button>
              </li>
            );
          }
          return (
            <li key={slot} className="rounded-control border border-line bg-paper px-4 py-3.5">
              <p className="text-sm text-ink-soft">{textFor(row.prompt_id)}</p>
              <p className="display mt-1 whitespace-pre-wrap break-words text-xl leading-snug">{row.answer}</p>
              <div className="-mx-2 mt-2 flex gap-1">
                <Button variant="ghost" size="sm" className="h-11" onClick={() => setEditing(slot)}>
                  <Pencil className="size-4" aria-hidden /> Edit
                </Button>
                <Button variant="ghost" size="sm" className="h-11 text-danger" onClick={() => setRemoving(row)}>
                  <Trash2 className="size-4" aria-hidden /> Remove
                </Button>
              </div>
            </li>
          );
        })}
      </ol>

      {editing !== null ? (
        <PromptDialog
          key={editing}
          userId={user.id}
          slot={editing}
          existing={mine.find((m) => m.position === editing) ?? null}
          catalog={catalog}
          taken={mine.filter((m) => m.position !== editing).map((m) => m.prompt_id)}
          onClose={() => setEditing(null)}
          onSaved={async () => {
            await afterChange();
            setEditing(null);
          }}
        />
      ) : null}

      <ConfirmDialog
        open={Boolean(removing)}
        onOpenChange={(open) => {
          if (!open && !busy) setRemoving(null);
        }}
        title="Remove this prompt?"
        description="Your answer is deleted. You can add a different prompt in its place."
        confirmLabel="Remove prompt"
        destructive
        loading={busy}
        onConfirm={remove}
      />
    </div>
  );
}

function PromptDialog({
  userId, slot, existing, catalog, taken, onClose, onSaved,
}: {
  userId: string;
  slot: number;
  existing: ProfilePromptRow | null;
  catalog: Prompt[];
  taken: number[];
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const options = catalog.filter((p) => !taken.includes(p.id));
  const [promptId, setPromptId] = React.useState<string>(existing ? String(existing.prompt_id) : "");
  const [answer, setAnswer] = React.useState(existing?.answer ?? "");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const id = Number(promptId);
    if (!promptId || !Number.isInteger(id)) return setError("Choose a prompt to answer.");
    const text = answer.trim();
    if (!text) return setError("Write an answer.");
    if (text.length > MAX_ANSWER) return setError(`Keep your answer to ${MAX_ANSWER} characters.`);
    setBusy(true);
    try {
      const table = supabaseBrowser().from("profile_prompts");
      if (existing) {
        ensureOk(await table.update({ prompt_id: id, answer: text }).eq("id", existing.id).eq("user_id", userId));
      } else {
        ensureOk(await table.insert({ user_id: userId, prompt_id: id, answer: text, position: slot }));
      }
      await onSaved();
      toast.success(existing ? "Prompt updated" : "Prompt added");
    } catch (err) {
      const message = errorMessage(err);
      setError(/duplicate key/i.test(message) ? "You have already answered that prompt. Choose a different one." : message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !busy && onClose()}>
      <DialogContent title={existing ? "Edit prompt" : "Add a prompt"} description="Specific answers start better conversations than general ones.">
        <form onSubmit={save} noValidate className="space-y-4">
          <Field label="Prompt" htmlFor={`prompt-select-${slot}`}>
            <Select id={`prompt-select-${slot}`} value={promptId} onChange={(e) => setPromptId(e.target.value)} required>
              <option value="" disabled>Choose a prompt</option>
              {existing && !options.some((p) => p.id === existing.prompt_id) ? (
                <option value={existing.prompt_id}>A prompt that is no longer offered</option>
              ) : null}
              {options.map((p) => <option key={p.id} value={p.id}>{p.text}</option>)}
            </Select>
          </Field>
          <Field label="Your answer" htmlFor={`prompt-answer-${slot}`} counter={`${answer.length}/${MAX_ANSWER}`}>
            <Textarea
              id={`prompt-answer-${slot}`}
              value={answer}
              maxLength={MAX_ANSWER}
              onChange={(e) => setAnswer(e.target.value)}
              required
            />
          </Field>
          <FormError message={error} />
          <div className="flex flex-col gap-2 sm:flex-row-reverse">
            <Button type="submit" block loading={busy}>Save prompt</Button>
            <Button variant="outline" block disabled={busy} onClick={onClose}>Cancel</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
