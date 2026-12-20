"use client";

import * as React from "react";
import { DropdownMenu } from "radix-ui";
import { ArrowLeft, ArrowRight, ImagePlus, Loader2, Lock, LockOpen, MoreHorizontal, Star, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { useMe } from "@/components/app/auth-provider";
import { Photo } from "@/components/app/photo";
import { rpc, useQuery } from "@/components/app/use-rpc";
import { ConfirmDialog } from "@/components/ui/confirm";
import { ErrorState, Skeleton } from "@/components/ui/feedback";
import { supabaseBrowser } from "@/lib/supabase/client";
import { PHOTO_LIMITS } from "@/lib/constants";
import { removeFile, uploadImage, validateImage } from "@/lib/media";
import { cn, errorMessage } from "@/lib/utils";
import type { PhotoRow } from "@/lib/types";
import { ensureOk, loadPhotos } from "./data";

type Album = "public" | "private";

function sortAlbum(rows: PhotoRow[], album: Album): PhotoRow[] {
  return rows
    .filter((r) => r.is_private === (album === "private"))
    .sort((a, b) => a.position - b.position || a.created_at.localeCompare(b.created_at));
}

function nextPosition(rows: PhotoRow[]): number {
  return rows.reduce((max, r) => Math.max(max, r.position), 0) + 1;
}

interface PhotoManagerProps {
  /** Called after every successful change, with the latest rows. */
  onChange?: (photos: PhotoRow[]) => void;
}

/**
 * The person's own photos: up to six public ones (one of them the main photo) and a separate
 * private album that is only shown to people they choose to share it with.
 */
export function PhotoManager({ onChange }: PhotoManagerProps) {
  const { user } = useMe();
  const onChangeRef = React.useRef(onChange);
  React.useEffect(() => {
    onChangeRef.current = onChange;
  });

  const query = useQuery<PhotoRow[]>(`photos:${user.id}`, async () => {
    const rows = await loadPhotos(user.id);
    onChangeRef.current?.(rows);
    return rows;
  });
  const { reload, setData } = query;
  const [uploading, setUploading] = React.useState<{ album: Album; done: number; total: number } | null>(null);
  const [errors, setErrors] = React.useState<Record<Album, string | null>>({ public: null, private: null });
  const [busyId, setBusyId] = React.useState<string | null>(null);
  const [toDelete, setToDelete] = React.useState<PhotoRow | null>(null);
  const [deleting, setDeleting] = React.useState(false);

  const rows = query.data ?? [];
  const publicPhotos = sortAlbum(rows, "public");
  const privatePhotos = sortAlbum(rows, "private");

  /** Make sure one approved public photo is the main one. */
  async function ensurePrimary(): Promise<void> {
    const fresh = await loadPhotos(user.id);
    const candidates = sortAlbum(fresh, "public").filter((r) => r.moderation_status === "approved");
    if (candidates.length > 0 && !candidates.some((r) => r.is_primary)) {
      await rpc("set_primary_photo", { p_photo: candidates[0]!.id });
    }
  }

  async function addFiles(album: Album, files: File[]) {
    setErrors((e) => ({ ...e, [album]: null }));
    const current = album === "public" ? publicPhotos : privatePhotos;
    const limit = album === "public" ? PHOTO_LIMITS.maxPublic : PHOTO_LIMITS.maxPrivate;
    const room = limit - current.length;
    if (room <= 0) {
      setErrors((e) => ({ ...e, [album]: `You can have up to ${limit} photos here. Delete one to add another.` }));
      return;
    }
    const accepted = files.slice(0, room);
    const problems: string[] = [];
    if (files.length > room) problems.push(`Only ${room} more ${room === 1 ? "photo fits" : "photos fit"} here, so the rest were skipped.`);

    setUploading({ album, done: 0, total: accepted.length });
    let position = nextPosition(current);
    let added = 0;
    for (const file of accepted) {
      const invalid = validateImage(file);
      if (invalid) {
        problems.push(accepted.length > 1 ? `${file.name}: ${invalid}` : invalid);
      } else {
        let path: string | null = null;
        try {
          path = await uploadImage("photos", user.id, file);
          ensureOk(
            await supabaseBrowser()
              .from("profile_photos")
              .insert({ user_id: user.id, storage_path: path, position, is_private: album === "private" }),
          );
          position += 1;
          added += 1;
        } catch (err) {
          // The file was stored but could not be listed: do not leave it orphaned.
          if (path) await removeFile("photos", path).catch(() => undefined);
          problems.push(errorMessage(err, "That photo could not be uploaded. Try again."));
        }
      }
      setUploading((u) => (u ? { ...u, done: u.done + 1 } : u));
    }
    try {
      if (added > 0 && album === "public") await ensurePrimary();
    } catch {
      // The main photo can still be chosen by hand.
    }
    await reload();
    setUploading(null);
    if (problems.length) setErrors((e) => ({ ...e, [album]: problems.join(" ") }));
    else if (added > 0) toast.success(added === 1 ? "Photo added" : `${added} photos added`);
  }

  async function move(photo: PhotoRow, direction: -1 | 1) {
    const album = sortAlbum(rows, photo.is_private ? "private" : "public");
    const from = album.findIndex((p) => p.id === photo.id);
    const to = from + direction;
    if (from < 0 || to < 0 || to >= album.length) return;
    const order = [...album];
    order.splice(to, 0, order.splice(from, 1)[0]!);
    const positions = new Map(order.map((p, i) => [p.id, i + 1]));
    setData((prev) => (prev ?? []).map((p) => (positions.has(p.id) ? { ...p, position: positions.get(p.id)! } : p)));
    setBusyId(photo.id);
    try {
      await rpc("reorder_photos", { p_ids: order.map((p) => p.id) });
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      await reload();
      setBusyId(null);
    }
  }

  async function makePrimary(photo: PhotoRow) {
    setBusyId(photo.id);
    try {
      await rpc("set_primary_photo", { p_photo: photo.id });
      await reload();
      toast.success("Main photo updated");
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusyId(null);
    }
  }

  async function togglePrivacy(photo: PhotoRow) {
    const toPrivate = !photo.is_private;
    if (toPrivate && photo.is_primary) {
      toast.error("Your main photo has to stay public. Choose a different main photo first.");
      return;
    }
    const target = toPrivate ? privatePhotos : publicPhotos;
    const limit = toPrivate ? PHOTO_LIMITS.maxPrivate : PHOTO_LIMITS.maxPublic;
    if (target.length >= limit) {
      toast.error(toPrivate ? "Your private album is full." : "You already have six public photos.");
      return;
    }
    setBusyId(photo.id);
    try {
      ensureOk(
        await supabaseBrowser()
          .from("profile_photos")
          .update({ is_private: toPrivate, position: nextPosition(target) })
          .eq("id", photo.id)
          .eq("user_id", user.id),
      );
      if (!toPrivate) await ensurePrimary();
      await reload();
      toast.success(toPrivate ? "Moved to your private album" : "Moved to your public photos");
    } catch (err) {
      const message = errorMessage(err);
      toast.error(/check constraint|is_primary/i.test(message) ? "Your main photo has to stay public. Choose a different main photo first." : message);
      await reload();
    } finally {
      setBusyId(null);
    }
  }

  async function confirmDelete() {
    if (!toDelete) return;
    setDeleting(true);
    try {
      ensureOk(await supabaseBrowser().from("profile_photos").delete().eq("id", toDelete.id).eq("user_id", user.id));
      await removeFile("photos", toDelete.storage_path).catch(() => undefined);
      if (!toDelete.is_private) await ensurePrimary().catch(() => undefined);
      await reload();
      toast.success("Photo deleted");
      setToDelete(null);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setDeleting(false);
    }
  }

  if (query.error && !query.data) {
    return <ErrorState title="Your photos did not load" message={query.error} onRetry={() => void reload()} />;
  }
  if (!query.data) {
    return (
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3" role="status" aria-label="Loading your photos">
        {[0, 1, 2].map((i) => <Skeleton key={i} className="aspect-[4/5] rounded-card" />)}
      </div>
    );
  }

  const lastPublic = toDelete && !toDelete.is_private && publicPhotos.filter((p) => p.moderation_status === "approved").length <= 1;

  const albums: Array<{ album: Album; title: string; hint: string; photos: PhotoRow[]; limit: number }> = [
    {
      album: "public",
      title: "Public photos",
      hint: "Shown on your profile. The first impression is your main photo.",
      photos: publicPhotos,
      limit: PHOTO_LIMITS.maxPublic,
    },
    {
      album: "private",
      title: "Private album",
      hint: "Hidden from everyone. A match can ask to see it, and you decide each time. You can take access back.",
      photos: privatePhotos,
      limit: PHOTO_LIMITS.maxPrivate,
    },
  ];

  return (
    <div className="space-y-8">
      {albums.map(({ album, title, hint, photos, limit }) => {
        const isUploading = uploading?.album === album;
        return (
          <div key={album}>
            <div className="flex items-baseline justify-between gap-3">
              <h3 className="flex items-center gap-2 text-lg">
                {album === "private" ? <Lock className="size-4 text-ink-soft" aria-hidden /> : null}
                {title}
              </h3>
              <span className="text-sm tabular-nums text-ink-faint">{photos.length} of {limit}</span>
            </div>
            <p className="mt-1 text-sm text-ink-soft">{hint}</p>
            <ul className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
              {photos.map((photo, index) => (
                <PhotoTile
                  key={photo.id}
                  photo={photo}
                  index={index}
                  count={photos.length}
                  busy={busyId === photo.id}
                  disabled={Boolean(busyId) || Boolean(uploading)}
                  onMove={(d) => void move(photo, d)}
                  onPrimary={() => void makePrimary(photo)}
                  onTogglePrivacy={() => void togglePrivacy(photo)}
                  onDelete={() => setToDelete(photo)}
                />
              ))}
              {photos.length < limit ? (
                <li>
                  <AddTile
                    label={album === "private" ? "Add a private photo" : "Add a photo"}
                    uploading={isUploading ? uploading : null}
                    disabled={Boolean(uploading)}
                    onFiles={(files) => void addFiles(album, files)}
                  />
                </li>
              ) : null}
            </ul>
            <div aria-live="polite" className="mt-2 min-h-5 text-sm">
              {isUploading ? (
                <p className="text-ink-soft">
                  Uploading {Math.min(uploading.done + 1, uploading.total)} of {uploading.total}. Location data is removed from every photo.
                </p>
              ) : null}
              {errors[album] ? <p role="alert" className="text-danger">{errors[album]}</p> : null}
            </div>
          </div>
        );
      })}
      <p className="text-sm text-ink-soft">
        JPEG, PNG or WebP. Photos are resized and stripped of location data before they leave your device.
      </p>

      <ConfirmDialog
        open={Boolean(toDelete)}
        onOpenChange={(open) => {
          if (!open && !deleting) setToDelete(null);
        }}
        title="Delete this photo?"
        description={
          lastPublic
            ? "This is your only public photo. Your profile needs at least one to be shown to other people."
            : "It is removed from your profile and deleted from our storage. This cannot be undone."
        }
        confirmLabel="Delete photo"
        destructive
        loading={deleting}
        onConfirm={confirmDelete}
      />
    </div>
  );
}

function AddTile({
  label, uploading, disabled, onFiles,
}: {
  label: string;
  uploading: { done: number; total: number } | null;
  disabled: boolean;
  onFiles: (files: File[]) => void;
}) {
  const inputRef = React.useRef<HTMLInputElement>(null);
  return (
    <>
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        multiple
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          e.target.value = "";
          if (files.length) onFiles(files);
        }}
      />
      <button
        type="button"
        disabled={disabled}
        aria-busy={uploading ? true : undefined}
        onClick={() => inputRef.current?.click()}
        className="flex aspect-[4/5] w-full flex-col items-center justify-center gap-2 rounded-card border border-dashed border-ink-faint/60 bg-paper px-3 text-center text-sm text-ink-soft transition-colors hover:border-wine hover:text-wine disabled:pointer-events-none disabled:opacity-70"
      >
        {uploading ? (
          <>
            <Loader2 className="size-6 animate-spin" aria-hidden />
            <span>Uploading {Math.min(uploading.done + 1, uploading.total)} of {uploading.total}</span>
            <span className="h-1 w-20 overflow-hidden rounded-full bg-sand" aria-hidden>
              <span
                className="block h-full rounded-full bg-wine transition-[width] duration-300"
                style={{ width: `${Math.round(((uploading.done + 0.5) / uploading.total) * 100)}%` }}
              />
            </span>
          </>
        ) : (
          <>
            <ImagePlus className="size-6" strokeWidth={1.5} aria-hidden />
            <span>{label}</span>
          </>
        )}
      </button>
    </>
  );
}

function PhotoTile({
  photo, index, count, busy, disabled, onMove, onPrimary, onTogglePrivacy, onDelete,
}: {
  photo: PhotoRow;
  index: number;
  count: number;
  busy: boolean;
  disabled: boolean;
  onMove: (direction: -1 | 1) => void;
  onPrimary: () => void;
  onTogglePrivacy: () => void;
  onDelete: () => void;
}) {
  const removed = photo.moderation_status === "removed";
  const name = `${photo.is_private ? "Private photo" : "Photo"} ${index + 1}`;
  const iconButton =
    "grid size-10 place-items-center rounded-full text-ink hover:bg-sand disabled:pointer-events-none disabled:opacity-35";
  const item =
    "flex min-h-11 cursor-pointer select-none items-center gap-3 rounded-xl px-3 text-[0.95rem] outline-none data-[highlighted]:bg-sand";
  return (
    <li className="rounded-card border border-line/70 bg-paper p-1.5">
      <div className="relative">
        <Photo
          path={photo.storage_path}
          alt={name}
          className={cn("aspect-[4/5] rounded-2xl", removed && "opacity-40 grayscale")}
        />
        {photo.is_primary ? (
          <span className="absolute left-2 top-2 inline-flex h-7 items-center gap-1 rounded-full bg-wine px-2.5 text-xs font-medium text-paper">
            <Star className="size-3 fill-current" aria-hidden /> Main
          </span>
        ) : null}
        {removed ? (
          <div className="absolute inset-0 grid place-items-center p-3 text-center">
            <p className="rounded-control bg-paper/95 px-3 py-2 text-xs leading-snug text-danger">
              Removed by a moderator for breaking the guidelines. Other people cannot see it.
            </p>
          </div>
        ) : null}
        {busy ? (
          <div className="absolute inset-0 grid place-items-center bg-paper/50" role="status">
            <Loader2 className="size-6 animate-spin text-wine" aria-hidden />
            <span className="sr-only">Saving</span>
          </div>
        ) : null}
      </div>
      <div className="mt-1 flex items-center justify-between">
        <div className="flex">
          <button type="button" className={iconButton} disabled={disabled || index === 0} onClick={() => onMove(-1)} aria-label={`Move ${name} earlier`}>
            <ArrowLeft className="size-4" aria-hidden />
          </button>
          <button type="button" className={iconButton} disabled={disabled || index === count - 1} onClick={() => onMove(1)} aria-label={`Move ${name} later`}>
            <ArrowRight className="size-4" aria-hidden />
          </button>
        </div>
        <DropdownMenu.Root>
          <DropdownMenu.Trigger className={iconButton} disabled={disabled} aria-label={`More options for ${name}`}>
            <MoreHorizontal className="size-5" aria-hidden />
          </DropdownMenu.Trigger>
          <DropdownMenu.Portal>
            <DropdownMenu.Content
              align="end"
              sideOffset={6}
              className="z-50 min-w-56 rounded-2xl border border-line bg-paper p-1.5 shadow-float data-[state=open]:animate-fade"
            >
              {!removed && !photo.is_private && !photo.is_primary ? (
                <DropdownMenu.Item className={item} onSelect={onPrimary}>
                  <Star className="size-4" aria-hidden /> Make main photo
                </DropdownMenu.Item>
              ) : null}
              {!removed ? (
                <DropdownMenu.Item className={item} onSelect={onTogglePrivacy}>
                  {photo.is_private ? <LockOpen className="size-4" aria-hidden /> : <Lock className="size-4" aria-hidden />}
                  {photo.is_private ? "Make public" : "Move to private album"}
                </DropdownMenu.Item>
              ) : null}
              <DropdownMenu.Item className={cn(item, "text-danger")} onSelect={onDelete}>
                <Trash2 className="size-4" aria-hidden /> Delete
              </DropdownMenu.Item>
            </DropdownMenu.Content>
          </DropdownMenu.Portal>
        </DropdownMenu.Root>
      </div>
    </li>
  );
}
