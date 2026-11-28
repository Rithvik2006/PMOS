"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function TemplateDownload({ importId, scope }: { importId: string; scope: string }) {
  const [open, setOpen] = useState(false);
  const [presenter, setPresenter] = useState("");

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="outline" />}>Download AIESEC Template PowerPoint</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Presenter name</DialogTitle>
        </DialogHeader>
        <form action="/mes-extractor/report" method="get" className="space-y-4">
          <input type="hidden" name="id" value={importId} />
          <input type="hidden" name="scope" value={scope} />
          <input type="hidden" name="format" value="template-ppt" />
          <div className="space-y-2">
            <Label htmlFor="mes-presenter">Name on the cover</Label>
            <Input id="mes-presenter" name="presenter" value={presenter} onChange={(event) => setPresenter(event.target.value)} maxLength={100} required />
          </div>
          <DialogFooter>
            <Button type="submit" disabled={!presenter.trim()}>Download PowerPoint</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
