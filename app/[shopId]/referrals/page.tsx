import { ReferralsView } from "@/components/views";
import { requireFeature } from "@/lib/guards";

// Dev-only: the dashboard renders on the client after the session check, so instant-navigation
// validation has no static content to inspect here.
export const instant = false;

export default async function ReferralsPage({ params }: PageProps<"/[shopId]/referrals">) {
  await requireFeature(params, "referrals");
  return <ReferralsView />;
}
