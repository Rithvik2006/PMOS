import { Badge } from "@/components/ui/badge";

type Jm = { id: string; full_name: string };
type Sm = {
  id: string;
  full_name: string;
  departmentName: string | null;
  juniorManagers: Jm[];
  // PM Managers are rendered through the same branch as Senior Managers
  // (same tier, under the VP of People Management) but structurally never
  // have a Junior Managers roster, so the "no JMs yet" placeholder — which
  // implies they could have some — doesn't apply to them.
  noJuniorManagersTier?: boolean;
};
type Vp = { id: string; full_name: string; seniorManagers: Sm[] };

function SmBranch({ sm }: { sm: Sm }) {
  return (
    <div className="border-l-2 border-border pl-4">
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant="secondary">{sm.full_name}</Badge>
        {sm.departmentName && <span className="text-muted-foreground text-xs">{sm.departmentName}</span>}
      </div>
      {sm.juniorManagers.length > 0 && (
        <div className="mt-1.5 mb-3 flex flex-wrap gap-1.5 pl-4">
          {sm.juniorManagers.map((jm) => (
            <Badge key={jm.id} variant="outline">
              {jm.full_name}
            </Badge>
          ))}
        </div>
      )}
      {sm.juniorManagers.length === 0 && !sm.noJuniorManagersTier && (
        <p className="text-muted-foreground mt-1 mb-3 pl-4 text-xs">No Junior Managers yet.</p>
      )}
    </div>
  );
}

export function OrgChart({ vps, unassigned }: { vps: Vp[]; unassigned: Sm[] }) {
  if (vps.length === 0 && unassigned.length === 0) {
    return <p className="text-muted-foreground text-sm">No Senior Managers yet.</p>;
  }

  return (
    <div className="space-y-6">
      {vps.map((vp) => (
        <div key={vp.id} className="space-y-3">
          <Badge className="text-sm">{vp.full_name}</Badge>
          <div className="space-y-3 pl-2">
            {vp.seniorManagers.length === 0 ? (
              <p className="text-muted-foreground border-l-2 border-border pl-4 text-xs">
                No Senior Managers assigned yet.
              </p>
            ) : (
              vp.seniorManagers.map((sm) => <SmBranch key={sm.id} sm={sm} />)
            )}
          </div>
        </div>
      ))}

      {unassigned.length > 0 && (
        <div className="space-y-3">
          <Badge variant="outline" className="text-sm">
            Unassigned Senior Managers
          </Badge>
          <div className="space-y-3 pl-2">
            {unassigned.map((sm) => (
              <SmBranch key={sm.id} sm={sm} />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
