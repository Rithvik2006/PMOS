"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { strikeFormSchema, type StrikeFormValues } from "@/lib/validation/strikes";
import { createStrike, removeStrike } from "@/lib/actions/strikes";

type Subject = { id: string; full_name: string; teamId: string };

export function AddStrikeDialog({ jmSubjects, smSubjects }: { jmSubjects: Subject[]; smSubjects: Subject[] }) {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const form = useForm<StrikeFormValues>({
    resolver: zodResolver(strikeFormSchema),
    defaultValues: {
      subject_type: "sm",
      team_member_id: undefined,
      user_id: undefined,
      reason: "",
    },
  });

  const subjectType = form.watch("subject_type");
  const options = subjectType === "jm" ? jmSubjects : smSubjects;

  async function onSubmit(values: StrikeFormValues) {
    try {
      await createStrike(values);
      toast.success("Strike issued");
      setOpen(false);
      form.reset({ subject_type: values.subject_type, team_member_id: undefined, user_id: undefined, reason: "" });
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to issue strike");
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="destructive" />}>Issue strike</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Issue a strike</DialogTitle>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <FormField
              control={form.control}
              name="subject_type"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Who is this for?</FormLabel>
                  <Select
                    value={field.value}
                    onValueChange={(v) => {
                      field.onChange(v);
                      form.setValue("team_member_id", undefined);
                      form.setValue("user_id", undefined);
                    }}
                  >
                    <FormControl>
                      <SelectTrigger className="w-full">
                        <SelectValue>
                          {(value: string | null) => (value === "sm" ? "Senior Manager" : "Junior Manager")}
                        </SelectValue>
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      <SelectItem value="sm">Senior Manager</SelectItem>
                      <SelectItem value="jm">Junior Manager</SelectItem>
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name={subjectType === "jm" ? "team_member_id" : "user_id"}
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{subjectType === "jm" ? "Junior Manager" : "Senior Manager"}</FormLabel>
                  <Select value={field.value ?? ""} onValueChange={field.onChange}>
                    <FormControl>
                      <SelectTrigger className="w-full">
                        <SelectValue placeholder="Select person">
                          {(value: string | null) => options.find((o) => o.id === value)?.full_name ?? "Select person"}
                        </SelectValue>
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {options.map((o) => (
                        <SelectItem key={o.id} value={o.id}>
                          {o.full_name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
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
                    <Textarea {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <DialogFooter>
              <Button type="submit" variant="destructive" disabled={form.formState.isSubmitting}>
                {form.formState.isSubmitting ? "Issuing..." : "Issue strike"}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}

export function RemoveStrikeButton({ id }: { id: string }) {
  const router = useRouter();
  const [isPending, setIsPending] = useState(false);

  async function handleClick() {
    setIsPending(true);
    try {
      await removeStrike(id);
      toast.success("Strike removed");
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to remove");
    } finally {
      setIsPending(false);
    }
  }

  return (
    <Button variant="ghost" size="sm" onClick={handleClick} disabled={isPending}>
      Remove
    </Button>
  );
}
