import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

const MONTHLY = [
  ["Top Contributor Recognition", "Highlight top contributors."],
  ["iComm Recognition", "Share accomplishments in social media."],
  ["Exclusive Rewards", "Reward high-performing members with special items."],
  ["Leadership Points System", "Points accumulate for quarterly/semester rewards."],
];

const WEEKLY = [
  ["Departmental Awards", "Recognize departments meeting/exceeding targets."],
  ["Team Outing or Lunch", "Celebrate top teams with sponsored activities."],
  ["Unique Merchandise", "Award branded items to winning departments."],
];

const SEMESTER_END = [
  ["Top Contributor Awards", "Recognize exceptional members in each department."],
  ["Free Exchange Opportunity", "Award high-performers with a free exchange or conference waiver."],
  ["Leadership Development Certificate", "Personalized achievement certificates."],
  ["Public Acknowledgment", "Recognize winners at the semester end Gala/Annual General Meeting."],
  ["Carryover", "The points awarded at the end of the semester will be carried over to the next semester."],
];

function RoutineCard({ title, items }: { title: string; items: string[][] }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
      </CardHeader>
      <CardContent className="text-sm">
        <ul className="list-disc space-y-2 pl-5">
          {items.map(([name, description]) => (
            <li key={name}>
              <span className="font-medium">{name}:</span> {description}
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}

export default function RewardsFrameworkPage() {
  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-semibold tracking-tight">2026–27 Rewards & Recognition Framework</h1>
        <p className="text-muted-foreground mt-2">
          How Senior Managers and Junior Managers earn recognition across the year.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>General</CardTitle>
        </CardHeader>
        <CardContent className="text-sm">
          <ul className="list-disc space-y-2 pl-5">
            <li>Rewards and Recognitions are provided once every month and once every semester.</li>
            <li>
              <span className="font-medium">Note:</span> Any member irrespective of the department they are in can
              claim points allocated for other departments as well if they have fulfilled the criteria.
            </li>
          </ul>
        </CardContent>
      </Card>

      <div className="grid gap-4 md:grid-cols-2">
        <RoutineCard title="Monthly routine" items={MONTHLY} />
        <RoutineCard title="Weekly routine" items={WEEKLY} />
        <RoutineCard title="Semester-end routine" items={SEMESTER_END} />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Free Exchange RnR criteria</CardTitle>
        </CardHeader>
        <CardContent className="text-sm">
          <ul className="list-disc space-y-2 pl-5">
            <li>
              Department-specific goals for eligibility, e.g., revenue targets for BD, applicant numbers or URs for
              Marketing, and APDs/REs for Operations. (If the rewardee doesn&apos;t want a free exchange at all, they
              will get a full waiver for a national/local conference.)
            </li>
            <li>
              A member achieving 2000 points during the semester will be eligible to go for a free exchange with the
              registration fee completely waived off.
            </li>
          </ul>
        </CardContent>
      </Card>

      <div className="flex flex-wrap gap-3">
        <Link href="/rewards/leaderboard" className="text-primary text-sm hover:underline">
          View the live leaderboard →
        </Link>
        <Link href="/rewards/peer" className="text-primary text-sm hover:underline">
          Recognize a teammate →
        </Link>
      </div>
    </div>
  );
}
