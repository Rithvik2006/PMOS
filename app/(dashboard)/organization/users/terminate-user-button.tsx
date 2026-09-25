"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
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
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import {
  terminateUserFormSchema,
  type TerminateUserFormValues,
  resignUserFormSchema,
  type ResignUserFormValues,
} from "@/lib/validation/user";
import {
  terminateUser,
  resignUser,
  setUserActive,
  terminateTeamMember,
  resignTeamMember,
} from "@/lib/actions/users";

// Local calendar date as YYYY-MM-DD, the default for "when did they leave".
function today() {
  return new Date().toLocaleDateString("en-CA");
}

// kind "member" targets a roster Junior Manager with no login (id is the
// team_members id); the default targets a users row.
export function TerminateUserButton({
  id,
  fullName,
  kind = "user",
}: {
  id: string;
  fullName: string;
  kind?: "user" | "member";
}) {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const form = useForm<TerminateUserFormValues>({
    resolver: zodResolver(terminateUserFormSchema),
    defaultValues: { reason: "", effective_date: today() },
  });

  async function onSubmit(values: TerminateUserFormValues) {
    try {
      await (kind === "member" ? terminateTeamMember : terminateUser)(id, values);
      toast.success(`${fullName} terminated`);
      setOpen(false);
      form.reset();
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to terminate user");
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="destructive" size="sm" />}>Terminate</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Terminate {fullName}</DialogTitle>
        </DialogHeader>
        <p className="text-muted-foreground text-sm">
          {kind === "member"
            ? "They're removed from their team's active roster immediately."
            : "Their login is disabled immediately. This can be reversed later from the Disabled status."}
        </p>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <FormField
              control={form.control}
              name="effective_date"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Date terminated</FormLabel>
                  <FormControl>
                    <Input type="date" max={today()} {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="reason"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Reason</FormLabel>
                  <FormControl>
                    <Textarea placeholder="Why is this person being terminated?" rows={3} {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <DialogFooter>
              <Button type="submit" variant="destructive" disabled={form.formState.isSubmitting}>
                {form.formState.isSubmitting ? "Terminating..." : "Terminate"}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}

export function ResignUserButton({
  id,
  fullName,
  kind = "user",
}: {
  id: string;
  fullName: string;
  kind?: "user" | "member";
}) {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const form = useForm<ResignUserFormValues>({
    resolver: zodResolver(resignUserFormSchema),
    defaultValues: { note: "", effective_date: today() },
  });

  async function onSubmit(values: ResignUserFormValues) {
    try {
      await (kind === "member" ? resignTeamMember : resignUser)(id, values);
      toast.success(`${fullName} marked as resigned`);
      setOpen(false);
      form.reset();
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to mark user as resigned");
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="outline" size="sm" />}>Resigned</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Mark {fullName} as resigned</DialogTitle>
        </DialogHeader>
        <p className="text-muted-foreground text-sm">
          {kind === "member"
            ? "They're removed from their team's active roster immediately."
            : "Their login is disabled immediately. This can be reversed later from the Disabled status."}
        </p>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <FormField
              control={form.control}
              name="effective_date"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Date resigned</FormLabel>
                  <FormControl>
                    <Input type="date" max={today()} {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="note"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Note (optional)</FormLabel>
                  <FormControl>
                    <Textarea placeholder="e.g. last working day, handover notes" rows={3} {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <DialogFooter>
              <Button type="submit" disabled={form.formState.isSubmitting}>
                {form.formState.isSubmitting ? "Saving..." : "Confirm resignation"}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}

export function RestoreUserButton({ id, fullName }: { id: string; fullName: string }) {
  const router = useRouter();
  const [isPending, setIsPending] = useState(false);

  async function handleClick() {
    setIsPending(true);
    try {
      await setUserActive(id, true);
      toast.success(`${fullName} re-enabled`);
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to re-enable user");
    } finally {
      setIsPending(false);
    }
  }

  return (
    <Button variant="ghost" size="sm" onClick={handleClick} disabled={isPending}>
      Restore
    </Button>
  );
}
