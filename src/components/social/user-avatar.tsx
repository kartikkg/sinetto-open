import { cn } from "@/lib/utils";

const SIZES = { xs: "h-6 w-6 text-[10px]", sm: "h-8 w-8 text-xs", md: "h-10 w-10 text-sm", lg: "h-20 w-20 text-3xl", xl: "h-28 w-28 text-4xl" };

/** A profile picture (Google's, when they signed in with Google) or their initial. */
export function UserAvatar({
  user,
  size = "sm",
  className,
}: {
  user: { name: string | null; username: string | null; image?: string | null };
  size?: keyof typeof SIZES;
  className?: string;
}) {
  const label = user.name || user.username || "?";
  const classes = cn("inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-primary/20 font-bold text-primary", SIZES[size], className);

  if (user.image) {
    return (
      // Google avatars are small already and come from googleusercontent.com, which next/image isn't configured for.
      // eslint-disable-next-line @next/next/no-img-element
      <img src={user.image} alt="" className={cn(classes, "object-cover")} referrerPolicy="no-referrer" loading="lazy" />
    );
  }
  return (
    <span aria-hidden className={classes}>
      {label.charAt(0).toUpperCase()}
    </span>
  );
}
