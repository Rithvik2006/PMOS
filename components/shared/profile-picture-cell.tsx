"use client";

import { useState } from "react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";

function initials(name: string) {
  return name
    .split(" ")
    .map((p) => p[0])
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

// Org-manager-only column for the SM/JM directory tables: a small clickable
// thumbnail when a profile picture is set, so it's obvious at a glance who
// has one without opening each person's profile individually.
export function ProfilePictureCell({ fullName, avatarUrl }: { fullName: string; avatarUrl: string | null }) {
  const [open, setOpen] = useState(false);

  if (!avatarUrl) {
    return <span className="text-muted-foreground text-sm">No picture</span>;
  }

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="block cursor-pointer" aria-label={`View ${fullName}'s profile picture`}>
        <Avatar>
          <AvatarImage src={avatarUrl} alt={fullName} />
          <AvatarFallback>{initials(fullName)}</AvatarFallback>
        </Avatar>
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>{fullName}</DialogTitle>
          </DialogHeader>
          {/* eslint-disable-next-line @next/next/no-img-element -- a directly uploaded R2 public URL, not a Next-optimizable local asset */}
          <img src={avatarUrl} alt={fullName} className="mx-auto max-h-96 rounded-md object-contain" />
        </DialogContent>
      </Dialog>
    </>
  );
}
