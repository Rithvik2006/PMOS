"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { createRewardTaskCategory, updateRewardTaskCategory, deleteRewardTaskCategory } from "@/lib/actions/rewards";
import type { Tables } from "@/lib/types/database.types";

// A category (Business Development, iGV, Membership, ...) is a standalone
// grouping — not tied to TEA's real departments table. A task in any
// category can be awarded to a member of any department.
function CategoryForm({
  existing,
  onSubmit,
  submitLabel,
}: {
  existing?: Tables<"reward_task_categories">;
  onSubmit: (values: { name: string }) => Promise<void>;
  submitLabel: string;
}) {
  const [name, setName] = useState(existing?.name ?? "");
  const [isPending, setIsPending] = useState(false);

  async function handleSubmit() {
    if (!name.trim()) {
      toast.error("Name is required");
      return;
    }
    setIsPending(true);
    try {
      await onSubmit({ name });
    } finally {
      setIsPending(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="space-y-1.5">
        <label className="text-sm font-medium">Name</label>
        <Input value={name} onChange={(e) => setName(e.target.value)} />
      </div>
      <DialogFooter>
        <Button onClick={handleSubmit} disabled={isPending}>
          {isPending ? "Saving..." : submitLabel}
        </Button>
      </DialogFooter>
    </div>
  );
}

export function AddRewardTaskCategoryDialog() {
  const [open, setOpen] = useState(false);
  const router = useRouter();

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="outline" />}>Add category</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add category</DialogTitle>
        </DialogHeader>
        <CategoryForm
          submitLabel="Add"
          onSubmit={async (values) => {
            try {
              await createRewardTaskCategory(values);
              toast.success("Category added");
              setOpen(false);
              router.refresh();
            } catch (e) {
              toast.error(e instanceof Error ? e.message : "Failed to add category");
            }
          }}
        />
      </DialogContent>
    </Dialog>
  );
}

export function EditRewardTaskCategoryDialog({ category }: { category: Tables<"reward_task_categories"> }) {
  const [open, setOpen] = useState(false);
  const router = useRouter();

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="ghost" size="sm" />}>Edit</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Edit category</DialogTitle>
        </DialogHeader>
        <CategoryForm
          existing={category}
          submitLabel="Save"
          onSubmit={async (values) => {
            try {
              await updateRewardTaskCategory(category.id, values);
              toast.success("Category updated");
              setOpen(false);
              router.refresh();
            } catch (e) {
              toast.error(e instanceof Error ? e.message : "Failed to update category");
            }
          }}
        />
      </DialogContent>
    </Dialog>
  );
}

export function RemoveRewardTaskCategoryButton({ id }: { id: string }) {
  const [isPending, setIsPending] = useState(false);
  const router = useRouter();

  async function handleRemove() {
    setIsPending(true);
    try {
      await deleteRewardTaskCategory(id);
      toast.success("Category removed");
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to remove category");
    } finally {
      setIsPending(false);
    }
  }

  return (
    <Button variant="ghost" size="sm" onClick={handleRemove} disabled={isPending}>
      Remove
    </Button>
  );
}
