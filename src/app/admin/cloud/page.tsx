import { cloudConfig, tunnelCommand } from "@/lib/cloud/config";
import { getDemoMode } from "@/lib/cloud/demo-mode";
import { maskEmail } from "@/lib/cloud/privacy";
import { LiveBoard } from "./_components/live-board";

export const dynamic = "force-dynamic";

// Data is fetched client-side from /api/admin/cloud/live — see the note in
// /api/admin/cloud/clips/route.ts on why nothing here awaits the clips API.
export default async function CloudLivePage() {
  const demo = await getDemoMode();
  const email = cloudConfig.clipThisEmail;

  return (
    <LiveBoard
      timeZone={cloudConfig.timeZone}
      tunnelCommand={tunnelCommand()}
      demo={demo.on}
      notifyAddress={email ? (demo.on ? maskEmail(email) : email) : null}
    />
  );
}
