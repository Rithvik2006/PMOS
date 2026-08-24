"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { avatarFormSchema, type AvatarFormValues } from "@/lib/validation/personal-details";
import { updateOwnAvatar } from "@/lib/actions/profile";
import { uploadAvatarFile, removeAvatarFile } from "@/lib/storage";

function initials(name: string) {
  return name
    .split(" ")
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

export function AvatarField({
  userId,
  fullName,
  avatarUrl,
}: {
  userId: string;
  fullName: string;
  avatarUrl: string | null;
}) {
  const router = useRouter();
  const [preview, setPreview] = useState(avatarUrl ?? "");
  const [isUploading, setIsUploading] = useState(false);
  const form = useForm<AvatarFormValues>({
    resolver: zodResolver(avatarFormSchema),
    defaultValues: { avatar_url: avatarUrl ?? "" },
  });

  async function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setIsUploading(true);
    try {
      const url = await uploadAvatarFile(userId, file);
      const previousUrl = form.getValues("avatar_url");
      await updateOwnAvatar({ avatar_url: url });
      form.setValue("avatar_url", url);
      setPreview(url);
      toast.success("Profile picture updated");
      if (previousUrl) await removeAvatarFile(previousUrl);
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to upload profile picture");
    } finally {
      setIsUploading(false);
    }
  }

  return (
    <Form {...form}>
      <div className="flex flex-wrap items-end gap-4">
        <Avatar size="lg">
          <AvatarImage src={preview || undefined} alt={fullName} />
          <AvatarFallback>{initials(fullName)}</AvatarFallback>
        </Avatar>
        <FormField
          control={form.control}
          name="avatar_url"
          render={() => (
            <FormItem className="min-w-[240px] flex-1">
              <FormLabel>Profile picture</FormLabel>
              <FormControl>
                <Input type="file" accept="image/*" onChange={handleFile} disabled={isUploading} />
              </FormControl>
              {isUploading && <p className="text-muted-foreground text-xs">Uploading…</p>}
              <FormMessage />
            </FormItem>
          )}
        />
      </div>
    </Form>
  );
}
