import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { Card, CardContent } from "@/components/ui/card";
import { DirectoryTable } from "./directory-table";

export default async function DirectoryPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.role !== "senior_manager") redirect("/dashboard");

  const supabase = await createClient();
  const { data: sms } = await supabase
    .from("users")
    .select("id, full_name, role, email, phone, department:departments!users_department_id_fkey(name)")
    // PM Managers are Senior-Manager-tier, so they're listed alongside SMs.
    .in("role", ["senior_manager", "pm_manager"])
    .eq("is_active", true)
    .order("full_name");

  const smIds = (sms ?? []).map((s) => s.id);
  const { data: details } =
    smIds.length > 0
      ? await supabase.from("personal_details").select("user_id, nickname").in("user_id", smIds)
      : { data: [] as { user_id: string | null; nickname: string | null }[] };

  const nicknameByUser = new Map((details ?? []).map((d) => [d.user_id, d.nickname]));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Senior Manager Directory</h1>
        <p className="text-muted-foreground">Contact details for every Senior Manager / Team Leader and PM Manager</p>
      </div>

      <Card>
        <CardContent className="p-0">
          {!sms || sms.length === 0 ? (
            <p className="p-6 text-sm text-muted-foreground">No Senior Managers found.</p>
          ) : (
            <DirectoryTable
              currentUserId={user.id}
              sms={sms.map((sm) => ({
                id: sm.id,
                full_name: sm.full_name,
                is_pm_manager: sm.role === "pm_manager",
                nickname: nicknameByUser.get(sm.id) ?? null,
                department: sm.department?.name ?? null,
                email: sm.email,
                phone: sm.phone,
              }))}
            />
          )}
        </CardContent>
      </Card>
    </div>
  );
}
