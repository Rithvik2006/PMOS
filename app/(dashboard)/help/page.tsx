import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { ROLE_LABEL } from "@/lib/nav-config";
import { getVisibleNavItems } from "@/lib/visible-nav";
import { getHelpText } from "@/lib/help-content";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export default async function HelpPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  // Reuses the exact same nav sections this role actually sees — the two
  // never drift apart, since this list is the source of truth for the
  // sidebar too.
  const sections = (await getVisibleNavItems(user))
    .map((sec) => ({ ...sec, items: sec.items.filter((item) => item.href !== "/help") }))
    .filter((sec) => sec.items.length > 0);

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Instructions</h1>
        <p className="text-muted-foreground">
          A quick guide to every page you have access to as {ROLE_LABEL[user.role]}.
        </p>
      </div>

      <div className="space-y-6">
        {sections.map((sec) => (
          <div key={sec.title} className="space-y-3">
            <h2 className="label-caps text-muted-foreground">{sec.title}</h2>
            {sec.items.map((item) => {
              const text = getHelpText(item.href, user.role);
              return (
                <Card key={item.href}>
                  <CardHeader>
                    <CardTitle className="text-base">{item.label}</CardTitle>
                  </CardHeader>
                  <CardContent className="pt-0">
                    <p className="text-muted-foreground text-sm">
                      {text ?? "No description available yet for this page."}
                    </p>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}
