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
import { Checkbox } from "@/components/ui/checkbox";
import { updateUserFormSchema, type UpdateUserFormValues, USER_ROLES } from "@/lib/validation/user";
import { updateUser } from "@/lib/actions/users";
import { ROLE_LABEL } from "@/lib/nav-config";
import type { Tables } from "@/lib/types/database.types";

export function EditUserDialog({
  targetUser,
  departments,
  extraDepartmentIds,
}: {
  targetUser: Tables<"users">;
  departments: Tables<"departments">[];
  // Only meaningful when targetUser.role === "vice_president".
  extraDepartmentIds: string[];
}) {
  const [open, setOpen] = useState(false);
  const router = useRouter();

  const form = useForm<UpdateUserFormValues>({
    resolver: zodResolver(updateUserFormSchema),
    defaultValues: {
      id: targetUser.id,
      full_name: targetUser.full_name,
      email: targetUser.email,
      role: targetUser.role,
      department_id: targetUser.department_id,
      extra_department_ids: extraDepartmentIds,
      phone: targetUser.phone ?? "",
    },
  });

  const role = form.watch("role");
  const departmentId = form.watch("department_id");
  const extraDeptIds = form.watch("extra_department_ids") ?? [];

  async function onSubmit(values: UpdateUserFormValues) {
    try {
      await updateUser(values);
      toast.success(`${values.full_name} updated`);
      setOpen(false);
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to update user");
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="ghost" size="sm" />}>Edit</DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Edit {targetUser.full_name}</DialogTitle>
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
            {targetUser.role === "junior_manager" ? (
              <FormItem>
                <FormLabel>Role</FormLabel>
                <Input value={ROLE_LABEL[targetUser.role]} disabled />
                <p className="text-muted-foreground text-xs">
                  Junior Manager logins are managed from their Senior Manager&apos;s team page.
                </p>
              </FormItem>
            ) : (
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
                              value ? ROLE_LABEL[value] : "Select role"
                            }
                          </SelectValue>
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {USER_ROLES.map((r) => (
                          <SelectItem key={r} value={r}>
                            {ROLE_LABEL[r]}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
            )}
            {role !== "administrator" && role !== "lcp" && (
              <FormField
                control={form.control}
                name="department_id"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Department</FormLabel>
                    <Select
                      value={field.value ?? ""}
                      onValueChange={(next) => {
                        field.onChange(next);
                        form.setValue("extra_department_ids", extraDeptIds.filter((id) => id !== next));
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
                <div className="space-y-2 rounded-md border p-3">
                  {departments
                    .filter((d) => d.id !== departmentId)
                    .map((d) => {
                      const checked = extraDeptIds.includes(d.id);
                      return (
                        <label key={d.id} className="flex items-center gap-2 text-sm">
                          <Checkbox
                            checked={checked}
                            onCheckedChange={(next) => {
                              const nextIds = next
                                ? [...extraDeptIds, d.id]
                                : extraDeptIds.filter((id) => id !== d.id);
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
            <FormField
              control={form.control}
              name="phone"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Phone (optional)</FormLabel>
                  <FormControl>
                    <Input {...field} value={field.value ?? ""} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <DialogFooter>
              <Button type="submit" disabled={form.formState.isSubmitting}>
                {form.formState.isSubmitting ? "Saving..." : "Save changes"}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
