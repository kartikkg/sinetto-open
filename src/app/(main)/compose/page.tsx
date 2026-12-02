import { redirect } from "next/navigation";
import { getViewer } from "@/lib/social/viewer";
import { ComposePage } from "@/components/community/compose-page";

export const metadata = { title: "New post" };

/** A full screen to write in, for the post button on phones. */
export default async function Compose() {
  const viewer = await getViewer();
  if (!viewer) redirect("/auth/signin?callbackUrl=/compose");
  if (!viewer.username) redirect("/join?next=/compose");
  return (
    <div className="mx-auto max-w-2xl px-4 py-6 sm:px-6">
      <h1 className="mb-4 text-2xl font-bold">New post</h1>
      <ComposePage />
    </div>
  );
}
