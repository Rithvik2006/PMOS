import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getActivePeerQuestions, getPublicPeerResponses } from "@/lib/rewards-public-data";
import { PeerRecognitionForm } from "./peer-form";

// Reads via the admin client at request time (recent recognitions change
// often) — without this, Next statically prerenders the page at build
// time, when the service-role env vars aren't available.
export const dynamic = "force-dynamic";

export default async function PeerRecognitionPage() {
  const [questions, responses] = await Promise.all([getActivePeerQuestions(), getPublicPeerResponses()]);

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Peer Recognition</h1>
        <p className="text-muted-foreground">Recognize a teammate for something they did well.</p>
      </div>

      <PeerRecognitionForm questions={questions} />

      <div className="space-y-3">
        <h2 className="text-lg font-medium">Recent recognitions</h2>
        {responses.length === 0 ? (
          <p className="text-muted-foreground text-sm">No public recognitions yet.</p>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {responses.map((r) => (
              <Card key={r.id}>
                <CardHeader>
                  <CardTitle className="text-base">{r.nominee_name}</CardTitle>
                </CardHeader>
                <CardContent className="space-y-2 text-sm">
                  <p className="text-muted-foreground">From {r.nominator_name}</p>
                  {Object.values(r.answers)
                    .filter(Boolean)
                    .map((answer, i) => (
                      <p key={i}>{answer}</p>
                    ))}
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
