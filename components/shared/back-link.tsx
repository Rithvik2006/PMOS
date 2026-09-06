import Link from "next/link";
import { ArrowLeft } from "lucide-react";

// A "back to the parent list" link for pages reached by drilling into a
// specific record (a team's tracker, an audit cycle, a submission review,
// a member's PDP, ...). Plain <Link> rather than router.back() so it works
// the same after a full page reload or a direct link, not just same-tab
// navigation.
export function BackLink({ href, label }: { href: string; label: string }) {
  return (
    <Link
      href={href}
      className="text-muted-foreground hover:text-foreground mb-3 inline-flex items-center gap-1 text-sm"
    >
      <ArrowLeft className="size-4" />
      {label}
    </Link>
  );
}
