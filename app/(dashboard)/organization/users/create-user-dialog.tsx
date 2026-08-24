"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PasswordInput } from "@/components/ui/password-input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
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
  FormDescription,
} from "@/components/ui/form";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import {
  createUserFormSchema,
  type CreateUserFormValues,
  USER_ROLES,
} from "@/lib/validation/user";
import { createUser } from "@/lib/actions/users";
import type { Tables } from "@/lib/types/database.types";
import type { VicePresidentOption } from "./vp-option";

const ROLE_LABELS: Record<(typeof USER_ROLES)[number], string> = {
  administrator: "Administrator",
  lcp: "Local Committee President",
  vice_president: "Vice President",
  pm_manager: "PM Manager",
  senior_manager: "Senior Manager / Team Leader",
};

export function CreateUserDialog({
  departments,
  vicePresidents,
}: {
  departments: Tables<"departments">[];
  vicePresidents: VicePresidentOption[];
}) {
  const [open, setOpen] = useState(false);
  const router = useRouter();

  const form = useForm<CreateUserFormValues>({
    resolver: zodResolver(createUserFormSchema),
    defaultValues: {
      full_name: "",
      email: "",
      password: "",
      role: "senior_manager",
      department_id: null,
      extra_department_ids: [],
      phone: "",
      reports_to_id: null,
    },
  });

  const role = form.watch("role");
  const departmentId = form.watch("department_id");
  const extraDepartmentIds = form.watch("extra_department_ids");
  const eligibleVps = vicePresidents.filter((vp) => vp.departmentIds.includes(departmentId ?? ""));

  async function onSubmit(values: CreateUserFormValues) {
    try {
      await createUser(values);
      toast.success(`${values.full_name} created`);
      setOpen(false);
      form.reset();
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to create user");
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button />}>New user</DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Create user</DialogTitle>
          <DialogDescription>
            Set their login email and password directly. If the role is Senior Manager, a team
            roster is created for them automatically.
          </DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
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
                    <PasswordInput autoComplete="new-password" {...field} />
                  </FormControl>
                  <FormDescription>At least 8 characters. Share this with them directly.</FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="role"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Role</FormLabel>
                  <Select value={field.value} onValueChange={field.onChange}>
                    <FormControl>
                      <SelectTrigger className="w-full">
                        <SelectValue placeholder="Select role">
                          {(value: (typeof USER_ROLES)[number] | null) =>
                            value ? ROLE_LABELS[value] : "Select role"
                          }
                        </SelectValue>
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {USER_ROLES.map((r) => (
                        <SelectItem key={r} value={r}>
                          {ROLE_LABELS[r]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />
            {role !== "administrator" && role !== "lcp" && (
              <FormField
                control={form.control}
                name="department_id"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Department</FormLabel>
                    <Select
                      value={field.value ?? undefined}
                      onValueChange={(next) => {
                        field.onChange(next);
                        // Primary and additional departments can't overlap.
                        form.setValue(
                          "extra_department_ids",
                          extraDepartmentIds.filter((id) => id !== next),
                        );
                      }}
                    >
                      <FormControl>
                        <SelectTrigger className="w-full">
                          <SelectValue placeholder="Select department">
                            {(value: string | null) =>
                              departments.find((d) => d.id === value)?.name ?? "Select department"
                            }
                          </SelectValue>
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {departments.map((d) => (
                          <SelectItem key={d.id} value={d.id}>
                            {d.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
            )}
            {role === "vice_president" && (
              <FormItem>
                <FormLabel>Additional departments (optional)</FormLabel>
                <FormDescription>
                  A VP can cover more than one department — check any others they also manage.
                </FormDescription>
                <div className="space-y-2 rounded-md border p-3">
                  {departments
                    .filter((d) => d.id !== departmentId)
                    .map((d) => {
                      const checked = extraDepartmentIds.includes(d.id);
                      return (
                        <label key={d.id} className="flex items-center gap-2 text-sm">
                          <Checkbox
                            checked={checked}
                            onCheckedChange={(next) => {
                              const nextIds = next
                                ? [...extraDepartmentIds, d.id]
                                : extraDepartmentIds.filter((id) => id !== d.id);
                              form.setValue("extra_department_ids", nextIds);
                            }}
                          />
                          {d.name}
                        </label>
                      );
                    })}
                </div>
              </FormItem>
            )}
            {role === "senior_manager" && (
              <FormField
                control={form.control}
                name="reports_to_id"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Reports to (Vice President)</FormLabel>
                    <Select
                      value={field.value ?? undefined}
                      onValueChange={field.onChange}
                      disabled={!departmentId || eligibleVps.length === 0}
                    >
                      <FormControl>
                        <SelectTrigger className="w-full">
                          <SelectValue
                            placeholder={
                              !departmentId
                                ? "Select a department first"
                                : eligibleVps.length === 0
                                  ? "No VP assigned in this department yet"
                                  : "Select VP"
                            }
                          >
                            {(value: string | null) =>
                              eligibleVps.find((vp) => vp.id === value)?.full_name ?? "Select VP"
                            }
                          </SelectValue>
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {eligibleVps.map((vp) => (
                          <SelectItem key={vp.id} value={vp.id}>
                            {vp.full_name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormDescription>
                      Optional — can also be assigned later from Hierarchy.
                    </FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
            )}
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
            <DialogFooter>
              <Button type="submit" disabled={form.formState.isSubmitting}>
                {form.formState.isSubmitting ? "Creating..." : "Create user"}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
