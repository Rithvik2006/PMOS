import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  AddPeerQuestionDialog,
  EditPeerQuestionDialog,
  PeerQuestionActiveSwitch,
  RemovePeerQuestionButton,
  ResponsePublicSwitch,
  RemoveResponseButton,
} from "./peer-question-dialogs";
import { BackLink } from "@/components/shared/back-link";

const ORG_MANAGER_ROLES = ["administrator", "pm_manager", "lcp", "vice_president"];

export default async function PeerQuestionsPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (!ORG_MANAGER_ROLES.includes(user.role)) redirect("/rewards/console");

  const supabase = await createClient();
  const [{ data: questions }, { data: responses }] = await Promise.all([
    supabase.from("peer_questions").select("*").order("question_order"),
    supabase
      .from("peer_responses")
      .select("*, team_member:team_members(full_name), user:users!peer_responses_user_id_fkey(full_name)")
      .order("created_at", { ascending: false })
      .limit(100),
  ]);

  // Every question ever asked (active or not), in form order, so a response
  // shows its answer — or a dash for an unanswered optional one — for each.
  // Answers keyed by a since-deleted question have no text left to show.
  const knownQuestionIds = new Set((questions ?? []).map((q) => q.id));

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <BackLink href="/rewards/console" label="Back to Rewards" />
          <h1 className="text-2xl font-semibold tracking-tight">Peer Recognition</h1>
          <p className="text-muted-foreground">Manage the public nomination form and review submissions.</p>
        </div>
        <AddPeerQuestionDialog />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Questions</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {!questions || questions.length === 0 ? (
            <p className="text-muted-foreground p-6 text-sm">No questions added yet.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Question</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Required</TableHead>
                  <TableHead>Active</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {questions.map((q) => (
                  <TableRow key={q.id}>
                    <TableCell className="font-medium">{q.question_text}</TableCell>
                    <TableCell className="text-muted-foreground text-sm">
                      {q.question_type === "short_text" ? "Short text" : q.question_type === "choice" ? "Multiple choice" : "Long text"}
                    </TableCell>
                    <TableCell className="text-muted-foreground text-sm">{q.is_required ? "Yes" : "No"}</TableCell>
                    <TableCell>
                      <PeerQuestionActiveSwitch id={q.id} isActive={q.is_active} />
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-1">
                        <EditPeerQuestionDialog question={q} />
                        <RemovePeerQuestionButton id={q.id} />
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Responses</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {!responses || responses.length === 0 ? (
            <p className="text-muted-foreground p-6 text-sm">No responses yet.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Nominee</TableHead>
                  <TableHead>Nominator</TableHead>
                  <TableHead>Answers</TableHead>
                  <TableHead>Public</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {responses.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell className="font-medium">{r.team_member?.full_name ?? r.user?.full_name ?? "—"}</TableCell>
                    <TableCell>
                      {r.nominator_name}
                      {r.is_anonymous && <Badge variant="secondary" className="ml-2">Anonymous on public page</Badge>}
                      {r.nominator_email && <span className="text-muted-foreground"> ({r.nominator_email})</span>}
                    </TableCell>
                    <TableCell className="max-w-md whitespace-normal">
                      <dl className="space-y-2 text-sm">
                        {(questions ?? []).map((q) => {
                          const answer = ((r.answers as Record<string, string> | null) ?? {})[q.id]?.trim();
                          return (
                            <div key={q.id}>
                              <dt className="text-muted-foreground text-xs">
                                {q.question_text}
                                {!q.is_active && " (inactive)"}
                              </dt>
                              <dd className={answer ? "whitespace-pre-wrap" : "text-muted-foreground"}>{answer || "—"}</dd>
                            </div>
                          );
                        })}
                        {Object.entries((r.answers as Record<string, string> | null) ?? {})
                          .filter(([id, a]) => !knownQuestionIds.has(id) && a?.trim())
                          .map(([id, a]) => (
                            <div key={id}>
                              <dt className="text-muted-foreground text-xs">(Removed question)</dt>
                              <dd className="whitespace-pre-wrap">{a}</dd>
                            </div>
                          ))}
                      </dl>
                    </TableCell>
                    <TableCell>
                      <ResponsePublicSwitch id={r.id} isPublic={r.is_public} />
                    </TableCell>
                    <TableCell className="text-right">
                      <RemoveResponseButton id={r.id} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
