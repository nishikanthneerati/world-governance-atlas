import { Skeleton } from "@/components/ui/feedback";

/** Placeholder with the same rhythm as a profile: lead photo, facts, a prompt card. */
export function ProfileSkeleton() {
  return (
    <div role="status" aria-label="Loading profile" className="space-y-6">
      <Skeleton className="aspect-[4/5] w-full rounded-card" />
      <div className="space-y-3 px-1">
        <Skeleton className="h-4 w-2/3" />
        <Skeleton className="h-4 w-1/2" />
        <div className="flex gap-2 pt-1">
          <Skeleton className="h-7 w-28 rounded-full" />
          <Skeleton className="h-7 w-24 rounded-full" />
        </div>
      </div>
      <Skeleton className="h-40 w-full rounded-card" />
    </div>
  );
}
