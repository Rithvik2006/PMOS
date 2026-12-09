export const groups = [
  { id: "outgoing", title: "Outgoing Global Exchanges", office: "Front Office", color: "#faa596" },
  { id: "incoming", title: "Incoming Global Exchanges", office: "Front Office", color: "#a4eff3" },
  { id: "marketing", title: "Marketing", office: "Back Office", color: "#ddf679" },
  { id: "business", title: "Business Development", office: "Back Office", color: "#bfacff" },
  { id: "membership", title: "Membership", office: "Membership", color: "#faa596" },
] as const;

export type MetricGroup = (typeof groups)[number]["id"];
export type Metric = { id: string; group: MetricGroup; name: string; points: number };
export type Participant = { id: string; name: string; department: string | null };
export type Award = {
  id: string;
  participant: Participant;
  metricName: string;
  quantity: number;
  points: number;
  awardedAt: string;
  awardedBy: string;
  revoked?: { at: string; by: string };
};
export type Campaign = { metrics: Metric[]; awards: Award[] };

function metrics(group: MetricGroup, rows: [string, number][]): Metric[] {
  return rows.map(([name, points], index) => ({ id: `${group}-${index + 1}`, group, name, points }));
}

export const initialMetrics = [
  ...metrics("outgoing", [["Approval", 200], ["Realised", 300]]),
  ...metrics("incoming", [["Approval", 200], ["Realised", 350], ["EP Dayout or EP Exchange Standard Support", 30]]),
  ...metrics("marketing", [["URs or MoUs Signed", 300], ["Testimonials or Metaverse Content Made", 30]]),
  ...metrics("business", [["Money Raised for Aarambh (per 5k)", 50], ["Non-Monetary Partnership", 100], ["Cross-sales for NLS", 200]]),
  ...metrics("membership", [
    ["CC Applied for NLS", 20], ["External Roles Applied", 30], ["CC Selected for NLS", 40], ["External Roles Selected", 50],
    ["Mark or Get Approved as iXP", 300], ["Mark or Get Realised as iXP", 400], ["Get a Recruitment Pass Sale", 10],
  ]),
];

export function rankAwards(awards: Award[]) {
  const totals = new Map<string, { name: string; department: string | null; points: number }>();
  for (const { participant, points, revoked } of awards) {
    if (revoked) continue;
    const previous = totals.get(participant.id);
    if (previous) {
      previous.points += points;
    } else {
      totals.set(participant.id, { name: participant.name, department: participant.department, points });
    }
  }
  const ordered = [...totals.values()].sort((a, b) => b.points - a.points || a.name.localeCompare(b.name));
  let rank = 1;
  return ordered.map((row, index) => {
    if (index > 0 && row.points !== ordered[index - 1].points) rank = index + 1;
    return { ...row, rank };
  });
}
