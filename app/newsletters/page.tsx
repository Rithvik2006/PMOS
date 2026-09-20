import { getPublicNewsletters } from "@/lib/newsletter-public-data";
import { NewsletterCard } from "./newsletter-card";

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
            <NewsletterCard
              key={n.id}
              title={n.title}
              departmentName={n.department_name}
              monthLabel={formatMonth(n.issue_month)}
              thumbnailUrl={n.thumbnail_url}
              pdfUrl={n.pdf_url}
            />
          ))}
        </div>
      )}
    </div>
  );
}
