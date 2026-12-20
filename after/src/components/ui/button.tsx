import * as React from "react";
import { Slot } from "radix-ui";
import { cva, type VariantProps } from "class-variance-authority";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap font-medium transition-[background-color,color,border-color,transform] duration-150 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        primary: "bg-wine text-paper hover:bg-wine-deep",
        ink: "bg-ink text-paper hover:bg-ink/85",
        outline: "border border-line bg-paper text-ink hover:border-ink-faint",
        ghost: "text-ink hover:bg-sand",
        quiet: "text-ink-soft hover:text-ink underline-offset-4 hover:underline",
        danger: "bg-danger text-white hover:bg-danger/90",
        dangerOutline: "border border-danger/40 text-danger hover:bg-danger/5",
      },
      size: {
        sm: "h-9 rounded-full px-4 text-sm",
        md: "h-12 rounded-full px-6 text-[0.95rem]",
        lg: "h-14 rounded-full px-8 text-base",
        icon: "size-12 rounded-full",
        iconSm: "size-10 rounded-full",
      },
      block: { true: "w-full" },
    },
    defaultVariants: { variant: "primary", size: "md" },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
  loading?: boolean;
}

export function Button({
  className, variant, size, block, asChild, loading, disabled, children, type, ...props
}: ButtonProps) {
  const classes = cn(buttonVariants({ variant, size, block }), className);
  if (asChild) {
    return <Slot.Root className={classes} {...props}>{children}</Slot.Root>;
  }
  return (
    <button type={type ?? "button"} className={classes} disabled={disabled || loading} aria-busy={loading || undefined} {...props}>
      {loading ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
      {children}
    </button>
  );
}

export { buttonVariants };
