"use client";

import { Button } from "@/components/ui/button";

// Read-only presentation for a "team identity"-style record: name up top,
// then photo, then every other field stacked below, with a small Edit
// button in the corner — used by both Team Identity and MB Identity so
// entering edit mode is the exception, not the default view.
export function IdentityCard({
  name,
  photoUrl,
  fields,
  onEdit,
}: {
  name: string;
  photoUrl?: string | null;
  fields: { label: string; value: string | null | undefined }[];
  onEdit?: () => void;
}) {
  const populatedFields = fields.filter((f) => f.value && f.value.trim().length > 0);

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-4">
        <h2 className="text-2xl font-semibold tracking-tight">{name || "Untitled"}</h2>
        {onEdit && (
          <Button variant="outline" size="sm" onClick={onEdit}>
            Edit
          </Button>
        )}
      </div>

      {photoUrl && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={photoUrl}
          alt={name}
          className="aspect-square w-full max-w-xs border border-border object-cover"
        />
      )}

      {populatedFields.length === 0 ? (
        <p className="text-muted-foreground text-sm">Nothing added yet.</p>
      ) : (
        <div className="space-y-3">
          {populatedFields.map((f) => (
            <div key={f.label}>
              <p className="label-caps text-muted-foreground">{f.label}</p>
              <p className="mt-0.5 text-sm whitespace-pre-wrap">{f.value}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
