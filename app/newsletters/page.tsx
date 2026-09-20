import { getPublicNewsletters } from "@/lib/newsletter-public-data";

function formatMonth(issueMonth: string) {
  return new Date(`${issueMonth}T00:00:00`).toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
  });
}

export default async function NewslettersPage() {
  const newsletters = await getPublicNewsletters();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Newsletters</h1>
        <p className="text-muted-foreground">Monthly newsletters from every department.</p>
      </div>

      {newsletters.length === 0 ? (
        <p className="text-muted-foreground text-sm">No newsletters published yet.</p>
      ) : (
        <div className="grid grid-cols-2 gap-6 sm:grid-cols-3 md:grid-cols-4">
          {newsletters.map((n) => (
            <a
              key={n.id}
              href={n.pdf_url}
              target="_blank"
              rel="noreferrer"
              className="group flex flex-col gap-2"
            >
              <div className="bg-background aspect-[1/1.4142] w-full overflow-hidden rounded-md border shadow-sm transition-shadow group-hover:shadow-md">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={n.thumbnail_url}
                  alt={n.title}
                  className="h-full w-full object-cover"
                />
              </div>
              <div>
                <p className="text-sm font-medium group-hover:underline">{n.title}</p>
                <p className="text-muted-foreground text-xs">
                  {n.department_name ?? "—"} · {formatMonth(n.issue_month)}
                </p>
              </div>
            </a>
          ))}
        </div>
      )}
    </div>
  );
}
