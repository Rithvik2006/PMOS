"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { avatarFormSchema, type AvatarFormValues } from "@/lib/validation/personal-details";
import { updateOwnAvatar } from "@/lib/actions/profile";

function initials(name: string) {
  return name
    .split(" ")
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

export function AvatarField({ fullName, avatarUrl }: { fullName: string; avatarUrl: string | null }) {
  const router = useRouter();
  const [preview, setPreview] = useState(avatarUrl ?? "");
  const form = useForm<AvatarFormValues>({
    resolver: zodResolver(avatarFormSchema),
    defaultValues: { avatar_url: avatarUrl ?? "" },
  });

  async function onSubmit(values: AvatarFormValues) {
    try {
      await updateOwnAvatar(values);
      toast.success("Profile picture updated");
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to update profile picture");
    }
  }

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="flex flex-wrap items-end gap-4">
        <Avatar size="lg">
          <AvatarImage src={preview || undefined} alt={fullName} />
          <AvatarFallback>{initials(fullName)}</AvatarFallback>
        </Avatar>
        <FormField
          control={form.control}
          name="avatar_url"
          render={({ field }) => (
            <FormItem className="min-w-[240px] flex-1">
              <FormLabel>Profile picture URL</FormLabel>
              <FormControl>
                <Input
                  placeholder="https://..."
                  {...field}
                  onChange={(e) => {
                    field.onChange(e);
                    setPreview(e.target.value);
                  }}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
        <Button type="submit" disabled={form.formState.isSubmitting}>
          {form.formState.isSubmitting ? "Saving..." : "Save"}
        </Button>
      </form>
    </Form>
  );
}
