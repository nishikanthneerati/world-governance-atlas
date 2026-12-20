"use client";
/* eslint-disable @next/next/no-img-element --
   Photos are private files served through short-lived signed URLs. They must not pass through
   the shared image optimizer cache, so plain <img> is deliberate. Images are resized on upload. */

import * as React from "react";
import { ImageOff } from "lucide-react";
import { signedUrl, type Bucket } from "@/lib/media";
import { cn, initials } from "@/lib/utils";

export function useSignedUrl(bucket: Bucket, path: string | null | undefined) {
  const [state, setState] = React.useState<{ path: string | null; url: string | null; failed: boolean }>({
    path: null, url: null, failed: false,
  });
  React.useEffect(() => {
    let live = true;
    if (!path) return;
    void signedUrl(bucket, path).then((url) => {
      if (live) setState({ path, url, failed: !url });
    });
    return () => {
      live = false;
    };
  }, [bucket, path]);
  const current = state.path === path;
  return {
    url: current ? state.url : null,
    failed: current ? state.failed : false,
    loading: Boolean(path) && !current,
  };
}

interface PhotoProps {
  path: string | null | undefined;
  alt: string;
  bucket?: Bucket;
  className?: string;
  imgClassName?: string;
  eager?: boolean;
}

/** A private stored image. Fills its container; give the container an aspect ratio. */
export function Photo({ path, alt, bucket = "photos", className, imgClassName, eager }: PhotoProps) {
  const { url, failed } = useSignedUrl(bucket, path);
  const [loaded, setLoaded] = React.useState(false);
  const [broken, setBroken] = React.useState(false);
  const unavailable = !path || failed || broken;
  return (
    <div className={cn("relative overflow-hidden bg-sand", className)}>
      {!unavailable && !loaded ? <div aria-hidden className="absolute inset-0 animate-pulse bg-sand" /> : null}
      {unavailable ? (
        <div className="absolute inset-0 grid place-items-center text-ink-faint" role="img" aria-label={`${alt} (unavailable)`}>
          <ImageOff className="size-6" aria-hidden />
        </div>
      ) : url ? (
        <img
          src={url}
          alt={alt}
          loading={eager ? "eager" : "lazy"}
          decoding="async"
          draggable={false}
          onLoad={() => setLoaded(true)}
          onError={() => setBroken(true)}
          className={cn(
            "absolute inset-0 size-full object-cover transition-opacity duration-300",
            loaded ? "opacity-100" : "opacity-0",
            imgClassName,
          )}
        />
      ) : null}
    </div>
  );
}

interface AvatarProps {
  path: string | null | undefined;
  name: string | null | undefined;
  size?: "sm" | "md" | "lg" | "xl";
  className?: string;
}

export function Avatar({ path, name, size = "md", className }: AvatarProps) {
  const sizes = { sm: "size-9 text-sm", md: "size-12 text-base", lg: "size-16 text-xl", xl: "size-24 text-3xl" } as const;
  if (!path) {
    return (
      <div
        aria-hidden
        className={cn("grid shrink-0 place-items-center rounded-full bg-blush display text-wine-deep", sizes[size], className)}
      >
        {initials(name)}
      </div>
    );
  }
  return <Photo path={path} alt={name ? `${name}'s photo` : "Profile photo"} className={cn("shrink-0 rounded-full", sizes[size], className)} />;
}
