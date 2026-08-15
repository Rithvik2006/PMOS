"use client";

import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { DeleteWithExportDialog } from "@/components/shared/delete-with-export-dialog";
import { deleteUser } from "@/lib/actions/users";

export function DeleteUserButton({ id, fullName }: { id: string; fullName: string }) {
  const router = useRouter();

  async function handleDelete() {
    await deleteUser(id);
    toast.success("User deleted");
    router.refresh();
  }

  return (
    <DeleteWithExportDialog entityType="users" id={id} label={fullName} onConfirmDelete={handleDelete} />
  );
}
