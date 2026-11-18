import type { CurrentUser } from "@/lib/auth/session";

type Role = CurrentUser["role"];

type HelpEntry = {
  default: string;
  byRole?: Partial<Record<Role, string>>;
};

// Keyed by nav href. One entry per route that appears in any role's nav
// (see getNavItems in lib/nav-config.ts) — the Help page looks up exactly
// the hrefs a given role's own nav returns, so this list never has to be
// filtered separately per role.
const HELP_CONTENT: Record<string, HelpEntry> = {
  "/organization/pages": {
    default:
      "Archive any sidebar page to hide it from everyone except org managers. Archived pages vanish from other people's sidebar and show \"not found\" if opened — they aren't told it was archived. You still see archived pages, marked Archived.",
  },
  "/organization/new-term": {
    default:
      "Administrators only. Download everything TEA holds (one Excel workbook of all the data, and every stored file into a folder), then clear it for the next term. Clearing keeps Administrator, LCP and PM Manager logins, the departments and the app's settings, and optionally the reusable templates; everything else, including Cloudflare and Supabase files, is deleted for good. It stays locked until both downloads are done in the last 24 hours.",
  },
  "/dashboard": {
    default: "Your landing page — a snapshot of the numbers most relevant to you.",
    byRole: {
      administrator: "Org-wide counts (departments, users, teams, Junior Managers) with quick links into each area.",
      lcp: "Org-wide counts (departments, users, teams, Junior Managers) with quick links into each area.",
      pm_manager: "Org-wide counts (departments, users, teams, Junior Managers) with quick links into each area.",
      vice_president:
        "Your department's Senior Manager and Junior Manager counts — or, if you're VP of People Management, the full org-wide summary.",
      senior_manager:
        "Your team's PDP completion, Target vs Achieved, Efficiency, and Engagement — as a team average and per Junior Manager. Toggle between this month and all-time.",
      junior_manager:
        "Your own PDP, Target vs Achieved, Efficiency, and Engagement, plus your full PDP detail, weekly tasks, and engagement history.",
    },
  },
  "/organization/departments": {
    default:
      "Create, rename, reclassify (Front Office / Back Office / People Management), archive, or permanently delete departments. Deleting cascades to everything under that department — you'll see a warning and can export a CSV of what's about to be removed first.",
  },
  "/organization/users": {
    default:
      "Create login accounts, edit details, reset passwords, deactivate, or permanently delete users. Deleting a user cascades to everything tied to them (same CSV-export warning as Departments).",
  },
  "/organization/hierarchy": {
    default:
      "Assign each Senior Manager (and PM Manager, under People Management) to the Vice President they report to. The org chart at the top shows the current VP → SM/PM Manager → Junior Manager structure.",
  },
  "/weekly-reports": {
    default:
      "Week-by-week report for every team: tasks assigned and completed, target vs achieved, engagements and reward points, with a six-week trend, department comparison and a list of teams that need attention. Filter by department or Team Leader, and click a team to see each Junior Manager.",
  },
  "/team-tracker": {
    default:
      "Org-wide, read-only view into every team's PDP, performance, and engagement — drill into a department, then a team, to see individual Junior Managers.",
  },
  "/audits": {
    default: "Monthly audit cycles for the org.",
    byRole: {
      senior_manager:
        "Complete your team's monthly audit checklist here before the deadline — you can amend it during the correction window after review.",
      vice_president: "Review and release audit results for your department's Senior Managers.",
    },
  },
  "/organization/senior-managers": {
    default: "Browse every Senior Manager's profile — contact info and identity card.",
  },
  "/tasks-to-sm": {
    default:
      "Assign one-off tasks and Target-vs-Achieved goals to any Senior Manager or PM Manager, for the week or month. They'll see and check off what you assign on their own \"My Tasks\" page.",
  },
  "/mb-identity": {
    default:
      "The Management Body's shared identity page (name, song, values, vision) — visible to everyone, editable only by Administrator/LCP/PM Manager/VP.",
  },
  "/strikes": {
    default: "Issue and view strikes recorded against members, with reasons and history.",
  },
  "/calendar": {
    default:
      "A shared month-view calendar. Click a day to see or add events. Choose who can see an event when you create it (Senior Managers can only share with themselves or their own team).",
  },
  "/pdp": {
    default: "Your own Personal Development Plan — goals and progress you track for yourself.",
  },
  "/membership-status": {
    default: "Track and update your own AIESEC membership status milestones.",
  },
  "/leadership": {
    default: "Track your own leadership role history and development.",
  },
  "/lec-phases": {
    default: "Track your progress through the LEC (Local Entity Committee) phases.",
  },
  "/lec": {
    default: "Log what you've implemented from the LEC checklist for your team/department.",
  },
  "/ixp": {
    default: "Track your iXP (exchange program) activity.",
  },
  "/gcp": {
    default: "Log and browse Good Case Practices — what worked, so others can reuse it.",
  },
  "/attendance": {
    default: "Attendance records.",
    byRole: {
      senior_manager: "Your own attendance history, plus your team's attendance if you record it for them.",
      administrator: "Org-wide attendance across every department, with department and view filters.",
      lcp: "Org-wide attendance across every department, with department and view filters.",
      pm_manager: "Org-wide attendance across every department, with department and view filters.",
      vice_president: "Attendance for your department (or org-wide, if you're VP of People Management).",
    },
  },
  "/performance-parameters": {
    default:
      "Define the org-wide performance parameters (the metrics tracked on the weekly Target vs Achieved grid) — Senior Managers can still add their own team-specific ones.",
  },
  "/analytics": {
    default: "Org-wide charts and dashboards — always computed live from current data.",
  },
  "/activity-log": {
    default: "A read-only audit trail of who changed what, and when, across the system.",
  },
  "/department-reports": {
    default:
      "A full report for one department over a week, month or AIESEC quarter (Q1 Feb–Apr, Q2 May–Jul, Q3 Aug–Oct, Q4 Nov–Jan): HR size (JMs, SMs, VPs, joiners and leavers), tasks assigned to and completed by JMs and SMs, targets (TVA) achieved, every performance parameter totalled (e.g. oGV approvals), engagements and attendance, rewards given, and a per-team breakdown. Download PDF gives the same report as a document with its charts, and Download PPT gives it as a presentation. Pick a team to get the same report for just that team, broken down by Junior Manager, with the same downloads. The switch under the filters lets Senior Managers download their own team's report from My Team; it is off until you turn it on.",
  },
  "/gb-meetings": {
    default:
      "Department GB Meetings. Create a meeting for a department, mark which Junior Managers attended, record each person's answers to the standing GBM questions (ratings, Yes/No or text, each with remarks), then click Give report for a full report, with names or anonymous (teams shown in both), downloadable as PDF or CSV. Edit questions changes the question set for future meetings only. Only Administrators, LCP, PM Managers and the People Management VP can see this.",
  },
  "/game": {
    default:
      "A quick break: the AIESEC Runner game (the same one TEA shows when you're offline). Jump the luggage and passports, duck under planes, and beat your high score. The leaderboard shows this week's and all-time best scores, My team pits your team's Junior Managers against their Senior Manager, and Teams shows that battle for every team. Turn on \"Hide me from leaderboards\" to keep your scores private.",
  },
  "/game/aiesecdle": {
    default:
      "A daily word game like Wordle, with AIESEC, travel, global-goals and Bengaluru words. Everyone gets the same word each day (it changes at midnight IST) and has 6 tries; green letters are in the right spot, yellow ones are in the word somewhere else. Leaderboards for today (fewest guesses), this week (points) and streaks (days in a row solved). Share result copies your emoji grid without giving the word away.",
  },
  "/game/deep-cuts": {
    default:
      "A daily facts game. Everyone gets the same five prompts each day (they change at midnight IST), each from a different topic: AIESEC, how the LC works, the Global Goals and the UN, the world and going on exchange, India and Bengaluru, and leadership and business concepts. Each prompt shows a board of answers and tells you how many are right. Tap the ones you know: each right answer is worth more than the last, up to 20 points a prompt and 100 a day. Bank at any time to keep what a prompt has earned and move on. A wrong tap uses one of your 2 saves for the day; with no saves left, a wrong tap wipes that prompt. When a prompt closes you see every right answer and a fact about it. Leaderboards for today (highest score), this week (total points) and streaks (days in a row played). Share result copies your coloured squares without giving answers away.",
  },
  "/game/mafia": {
    default:
      "A live party game for 5 to 16 people, best played on a call or in the same room. Open a table and share its code (or the invite link); once everyone has joined, the host deals each player a secret card. At night the Mafia pick someone to remove, the Doctor protects one player and the Detective investigates one. By day everyone talks it over and votes someone out; a tie means nobody goes. The town wins when all the Mafia are out, the Mafia win when they are as many as everyone else, and with 8 or more players a Jester wins alone by getting voted out. Players who are out become ghosts who see every card. Your card stays hidden on screen until you tap See my card. Tap Join call to see and hear the others: your camera shows in your seat, and you can turn your microphone or camera off at any time. Microphones are switched off for everyone during the night, and players who are out can only be heard by other ghosts.",
  },
  "/profile": {
    default:
      "Your own account: profile picture, personal details, and password. Everyone lands here to manage their own info regardless of role.",
  },
  "/vp": {
    default:
      "Your department's Senior Managers and their Junior Managers, read-only — the same data Team Tracker shows org-wide, scoped to just your department.",
  },
  "/sm/team": {
    default:
      "Your Junior Manager roster — add members, edit their details, remove them, and create their TEA logins so they can see their own PDP, performance, and engagement. When it has been switched on for Senior Managers, a Team report card lets you download your team's report for a week, month or quarter as a PDF or a presentation.",
  },
  "/my-tasks": {
    default: "Tasks and Target-vs-Achieved goals assigned to you by a VP, PM Manager, LCP, or Administrator — check off tasks as you complete them.",
  },
  "/team-building": {
    default: "Your team's identity — name, song, values, vision, goals, and photo.",
    byRole: {
      junior_manager: "Your team's identity — name, song, values, vision, goals, and photo, as set by your Senior Manager. Read-only for you.",
    },
  },
  "/team-pdp": {
    default: "Manage each Junior Manager's Personal Development Plan — up to two active PDPs per person, each with quarters and action steps.",
  },
  "/performance": {
    default:
      "Record each Junior Manager's weekly Target vs Achieved per performance parameter, and assign/track their weekly tasks.",
  },
  "/engagement": {
    default: "Log team engagement meetings (agenda, attendance, screenshots) and see attendance-rate summaries per Junior Manager.",
  },
  "/directory": {
    default: "Browse every other Senior Manager's profile across the org.",
  },
};

export function getHelpText(href: string, role: Role): string | null {
  const entry = HELP_CONTENT[href];
  if (!entry) return null;
  return entry.byRole?.[role] ?? entry.default;
}
