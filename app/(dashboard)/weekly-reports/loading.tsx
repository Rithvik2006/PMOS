import { PageSkeleton } from "@/components/shared/page-skeleton";

// The report opens with a row of metric cards, then charts and a table.
export default function Loading() {
  return <PageSkeleton variant="metrics" />;
}
