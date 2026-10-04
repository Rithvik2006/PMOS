import { PageSkeleton } from "@/components/shared/page-skeleton";

// Shown instantly (inside the dashboard shell) while any signed-in page streams in.
export default function Loading() {
  return <PageSkeleton variant="default" />;
}
