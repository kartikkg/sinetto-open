import { redirect } from "next/navigation";
import { FileUp } from "lucide-react";
import { auth } from "@/lib/auth";
import { ImportFlow } from "@/components/import/import-flow";

export const metadata = { title: "Import from TV Time or Letterboxd" };

export default async function ImportPage() {
  const session = await auth();
  if (!session?.user?.id) redirect("/auth/signin?callbackUrl=/import");

  return (
    <div className="mx-auto max-w-2xl px-4 py-8 sm:px-6">
      <div className="mb-6 flex items-center gap-3">
        <FileUp className="h-7 w-7 text-primary" />
        <div>
          <h1 className="text-3xl font-bold">Bring your history</h1>
          <p className="text-sm text-muted-foreground">From TV Time or Letterboxd. Free, and your files are read on this device.</p>
        </div>
      </div>
      <ImportFlow />
    </div>
  );
}
