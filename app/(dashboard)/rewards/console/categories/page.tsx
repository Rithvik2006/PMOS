import { redirect } from "next/navigation";

// Reward tasks are now the RnR metric parameters — managed under Metrics.
export default function RewardCategoriesPage() {
  redirect("/rewards/console/metrics");
}
