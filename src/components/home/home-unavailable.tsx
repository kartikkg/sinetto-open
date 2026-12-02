import { AlertTriangle } from "lucide-react";

export function HomeUnavailable({ action }: { action?: React.ReactNode }) {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center px-6 text-center">
      <AlertTriangle className="h-10 w-10 text-muted-foreground" />
      <h1 className="mt-4 text-xl font-semibold">Couldn&apos;t reach TMDB</h1>
      <p className="mt-2 max-w-md text-sm text-muted-foreground">
        Catalogue data is unavailable right now. Your watchlist and history are unaffected —
        reload in a moment.
      </p>
      {action}
    </div>
  );
}
