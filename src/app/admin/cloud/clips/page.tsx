import { cloudConfig, tunnelCommand } from "@/lib/cloud/config";
import { getDemoMode } from "@/lib/cloud/demo-mode";
import { ClipsView } from "../_components/clips-view";

export const dynamic = "force-dynamic";

// Data is fetched client-side from /api/admin/cloud/clips — see the note in
// that route on why nothing here awaits the clips API.
export default async function CloudClipsPage() {
  const demo = await getDemoMode();
  return (
    <ClipsView
      timeZone={cloudConfig.timeZone}
      tunnelCommand={tunnelCommand()}
      demo={demo.on}
    />
  );
}
