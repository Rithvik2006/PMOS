"use client";

import { useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Copy, ExternalLink, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { regenerateApplicationPublicLink, setApplicationPublicLink } from "@/lib/actions/application-public";

// The form's shared link: anyone with it can fill the form without a TEA
// login, giving their name and email instead.
export function PublicLinkForm({
  applicationId,
  initialEnabled,
  initialToken,
  isPublished,
}: {
  applicationId: string;
  initialEnabled: boolean;
  initialToken: string | null;
  isPublished: boolean;
}) {
  const router = useRouter();
  const [enabled, setEnabled] = useState(initialEnabled);
  const [token, setToken] = useState(initialToken);
  const [isBusy, setIsBusy] = useState(false);
  const origin = useSyncExternalStore(
    () => () => {},
    () => window.location.origin,
    () => "",
  );

  const link = token ? `${origin}/apply/${token}` : "";

  async function toggle(next: boolean) {
    setIsBusy(true);
    try {
      const res = await setApplicationPublicLink(applicationId, next);
      setEnabled(res.public_link_enabled);
      setToken(res.public_token);
      toast.success(next ? "Shared link switched on" : "Shared link switched off");
      router.refresh();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't change the shared link");
    } finally {
      setIsBusy(false);
    }
  }

  async function regenerate() {
    if (!window.confirm("Make a new link? The current link will stop working for anyone who has it.")) return;
    setIsBusy(true);
    try {
      const res = await regenerateApplicationPublicLink(applicationId);
      setToken(res.public_token);
      toast.success("New link made — the old one no longer works");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't make a new link");
    } finally {
      setIsBusy(false);
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      toast.success("Link copied");
    } catch {
      toast.error("Couldn't copy — select the link and copy it instead");
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Shared link</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <label className="flex items-start gap-3">
          <Switch checked={enabled} onCheckedChange={toggle} disabled={isBusy} className="mt-0.5" />
          <span className="space-y-0.5">
            <span className="block text-sm font-medium">Anyone with the link can fill this form</span>
            <span className="text-muted-foreground block text-xs">
              No TEA login needed. They give their name and email, and their response shows up under Responses
              marked &ldquo;Shared link&rdquo;. The form&apos;s dates and submission limits still apply (counted by email).
            </span>
          </span>
        </label>

        {enabled && token && (
          <div className="space-y-2">
            <div className="flex gap-2">
              <Input readOnly value={link} onFocus={(e) => e.currentTarget.select()} aria-label="Shared link" />
              <Button type="button" variant="outline" onClick={copy} disabled={!origin}>
                <Copy className="size-4" />
                Copy
              </Button>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                nativeButton={false}
                render={<a href={`/apply/${token}`} target="_blank" rel="noreferrer" />}
              >
                <ExternalLink className="size-4" />
                Open
              </Button>
              <Button type="button" variant="ghost" size="sm" onClick={regenerate} disabled={isBusy}>
                <RefreshCw className="size-4" />
                Make a new link
              </Button>
            </div>
            {!isPublished && (
              <p className="text-destructive text-xs">
                The form is still a draft — the link shows &ldquo;not open yet&rdquo; until you publish it above.
              </p>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
