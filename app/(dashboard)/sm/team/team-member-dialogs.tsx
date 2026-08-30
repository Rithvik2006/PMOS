"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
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
import {
  teamMemberFormSchema,
  type TeamMemberFormValues,
  MEMBERSHIP_STATUSES,
  jmLoginFormSchema,
  type JmLoginFormValues,
} from "@/lib/validation/team-member";
import {
  createTeamMember,
  updateTeamMember,
  setTeamMemberActive,
  createJuniorManagerLogin,
} from "@/lib/actions/team-members";
import type { Tables } from "@/lib/types/database.types";

const STATUS_LABELS: Record<(typeof MEMBERSHIP_STATUSES)[number], string> = {
  active: "Active",
  inactive: "Inactive",
  alumni: "Alumni",
  on_leave: "On Leave",
};

function TeamMemberFormFields({ form }: { form: ReturnType<typeof useForm<TeamMemberFormValues>> }) {
  return (
    <>
      <FormField
        control={form.control}
        name="full_name"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Full name</FormLabel>
            <FormControl>
              <Input {...field} />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
      <FormField
        control={form.control}
        name="email"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Email (optional)</FormLabel>
            <FormControl>
              <Input type="email" {...field} />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
      <FormField
        control={form.control}
        name="phone"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Phone (optional)</FormLabel>
            <FormControl>
              <Input {...field} />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
      <FormField
        control={form.control}
        name="membership_status"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Membership status</FormLabel>
            <Select value={field.value} onValueChange={field.onChange}>
              <FormControl>
                <SelectTrigger className="w-full">
                  <SelectValue>
                    {(value: (typeof MEMBERSHIP_STATUSES)[number] | null) =>
                      value ? STATUS_LABELS[value] : ""
                    }
                  </SelectValue>
                </SelectTrigger>
              </FormControl>
              <SelectContent>
                {MEMBERSHIP_STATUSES.map((s) => (
                  <SelectItem key={s} value={s}>
                    {STATUS_LABELS[s]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <FormMessage />
          </FormItem>
        )}
      />
    </>
  );
}

export function AddTeamMemberDialog() {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const form = useForm<TeamMemberFormValues>({
    resolver: zodResolver(teamMemberFormSchema),
    defaultValues: { full_name: "", email: "", phone: "", membership_status: "active" },
  });

  async function onSubmit(values: TeamMemberFormValues) {
    try {
      await createTeamMember(values);
      toast.success(`${values.full_name} added to your team`);
      setOpen(false);
      form.reset();
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to add Junior Manager");
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button />}>Add Junior Manager</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add Junior Manager</DialogTitle>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <TeamMemberFormFields form={form} />
            <DialogFooter>
              <Button type="submit" disabled={form.formState.isSubmitting}>
                {form.formState.isSubmitting ? "Adding..." : "Add"}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}

export function EditTeamMemberDialog({ member }: { member: Tables<"team_members"> }) {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const form = useForm<TeamMemberFormValues>({
    resolver: zodResolver(teamMemberFormSchema),
    defaultValues: {
      full_name: member.full_name,
      email: member.email ?? "",
      phone: member.phone ?? "",
      membership_status: member.membership_status,
    },
  });

  async function onSubmit(values: TeamMemberFormValues) {
    try {
      await updateTeamMember(member.id, values);
      toast.success("Updated");
      setOpen(false);
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to update");
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="ghost" size="sm" />}>
          Edit
        </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Edit {member.full_name}</DialogTitle>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <TeamMemberFormFields form={form} />
            <DialogFooter>
              <Button type="submit" disabled={form.formState.isSubmitting}>
                Save
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}

export function CreateJmLoginDialog({ teamMemberId, fullName }: { teamMemberId: string; fullName: string }) {
  const [open, setOpen] = useState(false);
  const router = useRouter();
  const form = useForm<JmLoginFormValues>({
    resolver: zodResolver(jmLoginFormSchema),
    defaultValues: { email: "", password: "" },
  });

  async function onSubmit(values: JmLoginFormValues) {
    // createJuniorManagerLogin returns { error } instead of throwing — a
    // thrown error here gets masked by Next into an opaque digest error
    // (see the action's own comment for why), so failures must be checked
    // as a return value instead of caught from a rejected promise.
    const result = await createJuniorManagerLogin(teamMemberId, values);
    if ("error" in result) {
      toast.error(result.error);
      return;
    }
    toast.success(`Login created for ${fullName}`);
    setOpen(false);
    form.reset();
    router.refresh();
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="outline" size="sm" />}>Create login</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Create login for {fullName}</DialogTitle>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <FormField
              control={form.control}
              name="email"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Email</FormLabel>
                  <FormControl>
                    <Input type="email" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="password"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Password</FormLabel>
                  <FormControl>
                    <Input type="text" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <DialogFooter>
              <Button type="submit" disabled={form.formState.isSubmitting}>
                {form.formState.isSubmitting ? "Creating..." : "Create login"}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}

export function RemoveTeamMemberButton({ member }: { member: Tables<"team_members"> }) {
  const router = useRouter();
  const [isPending, setIsPending] = useState(false);

  async function handleClick() {
    setIsPending(true);
    try {
      await setTeamMemberActive(member.id, !member.is_active);
      toast.success(member.is_active ? "Removed from team" : "Restored to team");
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to update");
    } finally {
      setIsPending(false);
    }
  }

  return (
    <Button variant="ghost" size="sm" onClick={handleClick} disabled={isPending}>
      {member.is_active ? "Remove" : "Restore"}
    </Button>
  );
}
