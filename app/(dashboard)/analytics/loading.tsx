import { PageSkeleton } from "@/components/shared/page-skeleton";

// Analytics opens with metric cards, then a table.
export default function Loading() {
  return <PageSkeleton variant="metrics" />;
}
