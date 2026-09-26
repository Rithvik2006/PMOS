"use client";

import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { DeleteWithExportDialog } from "@/components/shared/delete-with-export-dialog";
import { deleteUser, deleteTeamMember } from "@/lib/actions/users";

// kind "member" deletes a roster Junior Manager with no login (id is the team_members id).
export function DeleteUserButton({
  id,
  fullName,
  kind = "user",
}: {
  id: string;
  fullName: string;
  kind?: "user" | "member";
}) {
  const router = useRouter();

  async function handleDelete() {
    await (kind === "member" ? deleteTeamMember : deleteUser)(id);
    toast.success(kind === "member" ? "Junior Manager deleted" : "User deleted");
    router.refresh();
  }

  return (
    <DeleteWithExportDialog entityType={kind === "member" ? "team_members" : "users"} id={id} label={fullName} onConfirmDelete={handleDelete} />
  );
}
