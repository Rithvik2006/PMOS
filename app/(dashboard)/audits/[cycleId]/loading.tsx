import { PageSkeleton } from "@/components/shared/page-skeleton";

// An audit cycle is mostly a table of submissions.
export default function Loading() {
  return <PageSkeleton variant="table" />;
}
