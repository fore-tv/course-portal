import { cloudConfig, tunnelCommand } from "@/lib/cloud/config";
import { getDemoMode } from "@/lib/cloud/demo-mode";
import { ClipDetailView } from "../../_components/clip-detail-view";

export const dynamic = "force-dynamic";

// Data is fetched client-side from /api/admin/cloud/clips/[id] — see the note
// in /api/admin/cloud/clips/route.ts on why nothing here awaits the clips API.
export default async function CloudClipPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const demo = await getDemoMode();
  return (
    <ClipDetailView
      id={id}
      timeZone={cloudConfig.timeZone}
      tunnelCommand={tunnelCommand()}
      demo={demo.on}
    />
  );
}
