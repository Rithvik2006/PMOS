import { PageSkeleton } from "@/components/shared/page-skeleton";

// Public Rewards pages (inside the public header) while they load.
export default function Loading() {
  return <PageSkeleton variant="cards" />;
}
