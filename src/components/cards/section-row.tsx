import { cn } from "@/lib/utils";

export function HorizontalScroll({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={cn("flex gap-3 overflow-x-auto scrollbar-hide pb-2", className)}>
      {children}
    </div>
  );
}
