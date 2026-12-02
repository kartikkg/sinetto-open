import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Search, Home } from "lucide-react";

export default function NotFound() {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-4 text-center">
      <div className="space-y-4">
        <p className="text-8xl font-bold text-primary/20">404</p>
        <h1 className="text-2xl font-bold">Page not found</h1>
        <p className="text-muted-foreground max-w-sm">
          The page you&apos;re looking for doesn&apos;t exist or has been moved.
        </p>
        <div className="flex gap-3 justify-center pt-2">
          <Button asChild>
            <Link href="/"><Home className="h-4 w-4" /> Go home</Link>
          </Button>
          <Button variant="outline" asChild>
            <Link href="/discover"><Search className="h-4 w-4" /> Discover</Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
