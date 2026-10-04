import { PageSkeleton } from "@/components/shared/page-skeleton";

// Attendance is table-first.
export default function Loading() {
  return <PageSkeleton variant="table" />;
}
