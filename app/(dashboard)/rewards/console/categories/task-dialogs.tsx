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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { createRewardTask, updateRewardTask, deleteRewardTask } from "@/lib/actions/rewards";
import type { Tables } from "@/lib/types/database.types";

type CategoryOption = { id: string; name: string };

function TaskForm({
  categories,
  existing,
  onSubmit,
  submitLabel,
}: {
  categories: CategoryOption[];
  existing?: Tables<"reward_tasks">;
  onSubmit: (values: { category_id: string | null; name: string; points_value: number }) => Promise<void>;
  submitLabel: string;
}) {
  const [name, setName] = useState(existing?.name ?? "");
  const [pointsValue, setPointsValue] = useState(String(existing?.points_value ?? ""));
  const [categoryId, setCategoryId] = useState<string>(existing?.category_id ?? "__none");
  const [isPending, setIsPending] = useState(false);

  async function handleSubmit() {
    if (!name.trim() || pointsValue === "") {
      toast.error("Name and points value are required");
      return;
    }
    setIsPending(true);
    try {
      await onSubmit({
        category_id: categoryId === "__none" ? null : categoryId,
        name,
        points_value: Number(pointsValue),
      });
    } finally {
      setIsPending(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="space-y-1.5">
        <label className="text-sm font-medium">Category</label>
        <Select value={categoryId} onValueChange={(v) => v && setCategoryId(v)}>
          <SelectTrigger className="w-full">
            <SelectValue>
              {(value: string | null) =>
                value === "__none" || !value ? "No category" : (categories.find((c) => c.id === value)?.name ?? "No category")
              }
            </SelectValue>
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="__none">No category</SelectItem>
            {categories.map((c) => (
              <SelectItem key={c.id} value={c.id}>
                {c.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="space-y-1.5">
        <label className="text-sm font-medium">Name</label>
        <Input value={name} onChange={(e) => setName(e.target.value)} />
      </div>
      <div className="space-y-1.5">
        <label className="text-sm font-medium">Points value</label>
        <Input type="number" value={pointsValue} onChange={(e) => setPointsValue(e.target.value)} />
      </div>
      <DialogFooter>
        <Button onClick={handleSubmit} disabled={isPending}>
          {isPending ? "Saving..." : submitLabel}
        </Button>
      </DialogFooter>
    </div>
  );
}

export function AddRewardTaskDialog({ categories }: { categories: CategoryOption[] }) {
  const [open, setOpen] = useState(false);
  const router = useRouter();

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button />}>Add task</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add task</DialogTitle>
        </DialogHeader>
        <TaskForm
          categories={categories}
          submitLabel="Add"
          onSubmit={async (values) => {
            try {
              await createRewardTask(values);
              toast.success("Task added");
              setOpen(false);
              router.refresh();
            } catch (e) {
              toast.error(e instanceof Error ? e.message : "Failed to add task");
            }
          }}
        />
      </DialogContent>
    </Dialog>
  );
}

export function EditRewardTaskDialog({
  task,
  categories,
}: {
  task: Tables<"reward_tasks">;
  categories: CategoryOption[];
}) {
  const [open, setOpen] = useState(false);
  const router = useRouter();

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="ghost" size="sm" />}>Edit</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Edit task</DialogTitle>
        </DialogHeader>
        <TaskForm
          categories={categories}
          existing={task}
          submitLabel="Save"
          onSubmit={async (values) => {
            try {
              await updateRewardTask(task.id, values);
              toast.success("Task updated");
              setOpen(false);
              router.refresh();
            } catch (e) {
              toast.error(e instanceof Error ? e.message : "Failed to update task");
            }
          }}
        />
      </DialogContent>
    </Dialog>
  );
}

export function RemoveRewardTaskButton({ id }: { id: string }) {
  const [isPending, setIsPending] = useState(false);
  const router = useRouter();

  async function handleRemove() {
    setIsPending(true);
    try {
      await deleteRewardTask(id);
      toast.success("Task removed");
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to remove task");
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
