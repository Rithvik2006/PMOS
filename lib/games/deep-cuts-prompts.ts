import "server-only";
import type { DeepCutsTier } from "@/lib/games/deep-cuts";

// The prompt pool for AIESEC Deep Cuts. Server-only: which options are
// right (and how obvious each is) must not reach the browser before the
// player picks.
//
// Each prompt has several right answers (`answers`, with a tier: 1 = the
// one most people would say, 3 = the deep cut) and some wrong ones
// (`decoys`). Every prompt needs at least one tier-3 answer so a perfect
// day is always possible. Ids are stored in players' rows: keep them
// lowercase letters, digits and dashes, and don't rename one once it's live.
// To add a prompt, append it here; it joins the daily rotation by itself.

export type DeepCutsPrompt = {
  id: string;
  question: string;
  answers: { id: string; label: string; tier: Exclude<DeepCutsTier, 0> }[];
  decoys: { id: string; label: string }[];
  fact: string;
};

export const DEEP_CUTS_PROMPTS: DeepCutsPrompt[] = [
  // ---- AIESEC, the organisation ----
  {
    id: "founding-countries",
    question: "Pick a country whose students founded AIESEC in 1948.",
    answers: [
      { id: "france", label: "France", tier: 1 },
      { id: "netherlands", label: "Netherlands", tier: 1 },
      { id: "sweden", label: "Sweden", tier: 1 },
      { id: "belgium", label: "Belgium", tier: 2 },
      { id: "denmark", label: "Denmark", tier: 2 },
      { id: "norway", label: "Norway", tier: 2 },
      { id: "finland", label: "Finland", tier: 3 },
    ],
    decoys: [
      { id: "germany", label: "Germany" },
      { id: "united-kingdom", label: "United Kingdom" },
      { id: "switzerland", label: "Switzerland" },
      { id: "italy", label: "Italy" },
    ],
    fact: "AIESEC was founded in 1948 by students from seven countries: Belgium, Denmark, Finland, France, the Netherlands, Norway and Sweden.",
  },
  {
    id: "values",
    question: "Pick one of AIESEC's six values.",
    answers: [
      { id: "activating-leadership", label: "Activating Leadership", tier: 1 },
      { id: "striving-for-excellence", label: "Striving for Excellence", tier: 1 },
      { id: "living-diversity", label: "Living Diversity", tier: 2 },
      { id: "demonstrating-integrity", label: "Demonstrating Integrity", tier: 2 },
      { id: "enjoying-participation", label: "Enjoying Participation", tier: 3 },
      { id: "acting-sustainably", label: "Acting Sustainably", tier: 3 },
    ],
    decoys: [
      { id: "embracing-innovation", label: "Embracing Innovation" },
      { id: "building-trust", label: "Building Trust" },
      { id: "leading-with-empathy", label: "Leading with Empathy" },
      { id: "driving-results", label: "Driving Results" },
    ],
    fact: "The six values: Striving for Excellence, Demonstrating Integrity, Activating Leadership, Acting Sustainably, Enjoying Participation and Living Diversity.",
  },
  {
    id: "leadership-qualities",
    question: "Pick one of the four leadership qualities AIESEC develops.",
    answers: [
      { id: "world-citizen", label: "World Citizen", tier: 1 },
      { id: "self-aware", label: "Self Aware", tier: 2 },
      { id: "solution-oriented", label: "Solution Oriented", tier: 2 },
      { id: "empowering-others", label: "Empowering Others", tier: 3 },
    ],
    decoys: [
      { id: "risk-taker", label: "Risk Taker" },
      { id: "team-player", label: "Team Player" },
      { id: "critical-thinker", label: "Critical Thinker" },
      { id: "change-maker", label: "Change Maker" },
    ],
    fact: "AIESEC's Leadership Development Model has four qualities: Self Aware, Solution Oriented, Empowering Others and World Citizen.",
  },
  {
    id: "exchange-products",
    question: "Pick one of AIESEC's exchange products.",
    answers: [
      { id: "global-volunteer", label: "Global Volunteer", tier: 1 },
      { id: "global-talent", label: "Global Talent", tier: 2 },
      { id: "global-teacher", label: "Global Teacher", tier: 3 },
    ],
    decoys: [
      { id: "global-leader", label: "Global Leader" },
      { id: "global-scholar", label: "Global Scholar" },
      { id: "global-ambassador", label: "Global Ambassador" },
      { id: "global-explorer", label: "Global Explorer" },
    ],
    fact: "AIESEC's exchanges are Global Volunteer, Global Talent and Global Teacher.",
  },
  {
    id: "french-name",
    question: "AIESEC began as the initials of a French name. Pick a word from that name.",
    answers: [
      { id: "internationale", label: "Internationale", tier: 1 },
      { id: "association", label: "Association", tier: 1 },
      { id: "etudiants", label: "Étudiants", tier: 2 },
      { id: "economiques", label: "Économiques", tier: 2 },
      { id: "sciences", label: "Sciences", tier: 3 },
      { id: "commerciales", label: "Commerciales", tier: 3 },
    ],
    decoys: [
      { id: "echange", label: "Échange" },
      { id: "jeunesse", label: "Jeunesse" },
      { id: "universitaire", label: "Universitaire" },
      { id: "societe", label: "Société" },
    ],
    fact: "The name was Association Internationale des Étudiants en Sciences Économiques et Commerciales. Today AIESEC is simply its name, not an acronym.",
  },
  {
    id: "true-about-aiesec",
    question: "Pick a statement that is true about AIESEC.",
    answers: [
      { id: "founded-1948", label: "It was founded in 1948", tier: 1 },
      { id: "youth-run", label: "It is run by young people", tier: 1 },
      { id: "not-for-profit", label: "It is a not-for-profit", tier: 2 },
      { id: "non-political", label: "It is non-political", tier: 2 },
      { id: "hq-montreal", label: "Its global office is in Montreal", tier: 3 },
    ],
    decoys: [
      { id: "founded-1968", label: "It was founded in 1968" },
      { id: "part-of-un", label: "It is an agency of the United Nations" },
      { id: "hq-geneva", label: "Its global office is in Geneva" },
      { id: "government-run", label: "It is run by governments" },
    ],
    fact: "AIESEC is a youth-run, non-political, not-for-profit organisation founded in 1948. AIESEC International is based in Montreal, Canada.",
  },
  {
    id: "beginnings",
    question: "Pick a statement that is true about how AIESEC began.",
    answers: [
      { id: "after-ww2", label: "It started after the Second World War", tier: 1 },
      { id: "seven-countries", label: "Students from seven countries founded it", tier: 2 },
      { id: "economics-students", label: "It began with economics and business students", tier: 2 },
      { id: "french-name", label: "Its name was originally French", tier: 3 },
    ],
    decoys: [
      { id: "began-usa", label: "It began in the United States" },
      { id: "sports-club", label: "It started as a sports club" },
      { id: "founded-by-un", label: "The United Nations founded it" },
      { id: "began-1990", label: "It began in 1990" },
    ],
    fact: "After the Second World War, economics and business students from seven European countries founded AIESEC in 1948 to build understanding across borders.",
  },
  {
    id: "regions",
    question: "Pick one of AIESEC's four regions.",
    answers: [
      { id: "asia-pacific", label: "Asia Pacific", tier: 1 },
      { id: "europe", label: "Europe", tier: 1 },
      { id: "americas", label: "Americas", tier: 2 },
      { id: "middle-east-africa", label: "Middle East and Africa", tier: 3 },
    ],
    decoys: [
      { id: "oceania", label: "Oceania" },
      { id: "south-asia", label: "South Asia" },
      { id: "nordics", label: "Nordics" },
      { id: "latin-america", label: "Latin America" },
    ],
    fact: "AIESEC groups its countries into four regions: Asia Pacific, Europe, the Americas, and Middle East and Africa.",
  },
  {
    id: "exchange-stages",
    question: "Pick a stage an AIESEC exchange goes through, from signing up to coming home.",
    answers: [
      { id: "applied", label: "Applied", tier: 1 },
      { id: "accepted", label: "Accepted", tier: 1 },
      { id: "approved", label: "Approved", tier: 2 },
      { id: "realized", label: "Realized", tier: 2 },
      { id: "finished", label: "Finished", tier: 3 },
      { id: "completed", label: "Completed", tier: 3 },
    ],
    decoys: [
      { id: "shortlisted", label: "Shortlisted" },
      { id: "departed", label: "Departed" },
      { id: "graduated", label: "Graduated" },
      { id: "promoted", label: "Promoted" },
    ],
    fact: "An exchange moves through Applied, Accepted, Approved (APD), Realized (RE), Finished (FI) and Completed (CO).",
  },
  {
    id: "abbreviations",
    question: "Pick an abbreviation that is expanded correctly.",
    answers: [
      { id: "lc", label: "LC = Local Committee", tier: 1 },
      { id: "lcp", label: "LCP = Local Committee President", tier: 1 },
      { id: "igv", label: "iGV = Incoming Global Volunteer", tier: 2 },
      { id: "mc", label: "MC = Member Committee", tier: 2 },
      { id: "ai", label: "AI = AIESEC International", tier: 3 },
      { id: "ogta", label: "oGTa = Outgoing Global Talent", tier: 3 },
    ],
    decoys: [
      { id: "mc-main-council", label: "MC = Main Council" },
      { id: "lc-leadership-circle", label: "LC = Leadership Circle" },
      { id: "ai-alumni-institute", label: "AI = Alumni Institute" },
      { id: "igte-talent", label: "iGTe = Incoming Global Talent" },
    ],
    fact: "LC is a Local Committee, MC a Member Committee (a country's AIESEC) and AI is AIESEC International. iGTe is Incoming Global Teacher; Incoming Global Talent is iGTa.",
  },

  // ---- The Global Goals ----
  {
    id: "sdg-1-to-5",
    question: "Pick one of the first five Global Goals (SDGs 1 to 5).",
    answers: [
      { id: "no-poverty", label: "No Poverty", tier: 1 },
      { id: "zero-hunger", label: "Zero Hunger", tier: 1 },
      { id: "quality-education", label: "Quality Education", tier: 2 },
      { id: "good-health", label: "Good Health and Well-being", tier: 2 },
      { id: "gender-equality", label: "Gender Equality", tier: 3 },
    ],
    decoys: [
      { id: "climate-action", label: "Climate Action" },
      { id: "life-on-land", label: "Life on Land" },
      { id: "clean-water", label: "Clean Water and Sanitation" },
      { id: "reduced-inequalities", label: "Reduced Inequalities" },
    ],
    fact: "SDGs 1 to 5: No Poverty, Zero Hunger, Good Health and Well-being, Quality Education and Gender Equality.",
  },
  {
    id: "sdg-6-to-12",
    question: "Pick a Global Goal numbered between 6 and 12.",
    answers: [
      { id: "clean-water", label: "Clean Water and Sanitation", tier: 1 },
      { id: "clean-energy", label: "Affordable and Clean Energy", tier: 1 },
      { id: "decent-work", label: "Decent Work and Economic Growth", tier: 2 },
      { id: "sustainable-cities", label: "Sustainable Cities and Communities", tier: 2 },
      { id: "reduced-inequalities", label: "Reduced Inequalities", tier: 2 },
      { id: "responsible-consumption", label: "Responsible Consumption and Production", tier: 3 },
      { id: "industry-innovation", label: "Industry, Innovation and Infrastructure", tier: 3 },
    ],
    decoys: [
      { id: "no-poverty", label: "No Poverty" },
      { id: "climate-action", label: "Climate Action" },
      { id: "gender-equality", label: "Gender Equality" },
    ],
    fact: "SDGs 6 to 12 run from Clean Water and Sanitation (6) to Responsible Consumption and Production (12). Industry, Innovation and Infrastructure is 9.",
  },
  {
    id: "sdg-13-to-17",
    question: "Pick one of the last five Global Goals (SDGs 13 to 17).",
    answers: [
      { id: "climate-action", label: "Climate Action", tier: 1 },
      { id: "life-below-water", label: "Life Below Water", tier: 2 },
      { id: "life-on-land", label: "Life on Land", tier: 2 },
      { id: "peace-justice", label: "Peace, Justice and Strong Institutions", tier: 2 },
      { id: "partnerships", label: "Partnerships for the Goals", tier: 3 },
    ],
    decoys: [
      { id: "zero-hunger", label: "Zero Hunger" },
      { id: "quality-education", label: "Quality Education" },
      { id: "clean-energy", label: "Affordable and Clean Energy" },
      { id: "sustainable-cities", label: "Sustainable Cities and Communities" },
    ],
    fact: "SDGs 13 to 17: Climate Action, Life Below Water, Life on Land, Peace, Justice and Strong Institutions, and Partnerships for the Goals.",
  },
  {
    id: "sdg-real",
    question: "Only some of these are real Global Goals. Pick a real one.",
    answers: [
      { id: "zero-hunger", label: "Zero Hunger", tier: 1 },
      { id: "quality-education", label: "Quality Education", tier: 1 },
      { id: "decent-work", label: "Decent Work and Economic Growth", tier: 2 },
      { id: "life-below-water", label: "Life Below Water", tier: 2 },
      { id: "partnerships", label: "Partnerships for the Goals", tier: 3 },
      { id: "industry-innovation", label: "Industry, Innovation and Infrastructure", tier: 3 },
    ],
    decoys: [
      { id: "digital-access", label: "Digital Access for All" },
      { id: "universal-basic-income", label: "Universal Basic Income" },
      { id: "affordable-housing", label: "Affordable Housing" },
      { id: "space-exploration", label: "Space Exploration" },
    ],
    fact: "There are 17 Sustainable Development Goals, adopted by the United Nations in 2015 with a 2030 deadline.",
  },

  // ---- AIESEC in Bengaluru and TEA ----
  {
    id: "front-office",
    question: "Pick a front office department in AIESEC in Bengaluru.",
    answers: [
      { id: "igv", label: "iGV", tier: 1 },
      { id: "ogv", label: "oGV", tier: 1 },
      { id: "igta", label: "iGTa", tier: 2 },
      { id: "ogta", label: "oGTa", tier: 2 },
      { id: "igte", label: "iGTe", tier: 3 },
    ],
    decoys: [
      { id: "business-development", label: "Business Development" },
      { id: "marketing", label: "Marketing" },
      { id: "finance-legalities", label: "Finance & Legalities" },
      { id: "people-management", label: "People Management" },
    ],
    fact: "The front office runs the exchanges: iGV, iGTa, iGTe (incoming) and oGV, oGTa (outgoing).",
  },
  {
    id: "not-front-office",
    question: "Pick a department in AIESEC in Bengaluru that does not run exchanges itself.",
    answers: [
      { id: "marketing", label: "Marketing", tier: 1 },
      { id: "people-management", label: "People Management", tier: 1 },
      { id: "business-development", label: "Business Development", tier: 2 },
      { id: "finance-legalities", label: "Finance & Legalities", tier: 3 },
    ],
    decoys: [
      { id: "igv", label: "iGV" },
      { id: "ogv", label: "oGV" },
      { id: "igta", label: "iGTa" },
      { id: "ogta", label: "oGTa" },
    ],
    fact: "Marketing, Business Development, Finance & Legalities and People Management support the front office departments that run the exchanges.",
  },
  {
    id: "incoming-departments",
    question: "Pick a department that brings people to India on exchange.",
    answers: [
      { id: "igv", label: "iGV", tier: 1 },
      { id: "igta", label: "iGTa", tier: 2 },
      { id: "igte", label: "iGTe", tier: 3 },
    ],
    decoys: [
      { id: "ogv", label: "oGV" },
      { id: "ogta", label: "oGTa" },
      { id: "marketing", label: "Marketing" },
      { id: "business-development", label: "Business Development" },
    ],
    fact: "The small i means incoming: iGV (Global Volunteer), iGTa (Global Talent) and iGTe (Global Teacher). The o in oGV and oGTa means outgoing.",
  },
  {
    id: "tea-roles",
    question: "Pick a role someone can have on TEA.",
    answers: [
      { id: "junior-manager", label: "Junior Manager", tier: 1 },
      { id: "senior-manager", label: "Senior Manager", tier: 1 },
      { id: "vice-president", label: "Vice President", tier: 2 },
      { id: "lcp", label: "LCP", tier: 2 },
      { id: "pm-manager", label: "PM Manager", tier: 3 },
    ],
    decoys: [
      { id: "regional-director", label: "Regional Director" },
      { id: "secretary-general", label: "Secretary General" },
      { id: "chief-editor", label: "Chief Editor" },
      { id: "captain", label: "Captain" },
    ],
    fact: "TEA's roles are Junior Manager, Senior Manager, Vice President, LCP, PM Manager and Administrator.",
  },
  {
    id: "engagement-types",
    question: "Pick a kind of engagement a Senior Manager logs on TEA.",
    answers: [
      { id: "o2o", label: "O2O", tier: 1 },
      { id: "team-meet", label: "Team Meet", tier: 1 },
      { id: "synergy-meet", label: "Synergy Meet", tier: 2 },
      { id: "chill-space", label: "Chill Space", tier: 3 },
    ],
    decoys: [
      { id: "town-hall", label: "Town Hall" },
      { id: "stand-up", label: "Stand-up" },
      { id: "hackathon", label: "Hackathon" },
      { id: "retreat", label: "Retreat" },
    ],
    fact: "O2Os (one-on-ones), Team Meets, Synergy Meets with another team and Chill Spaces are all logged under Engagement.",
  },
  {
    id: "tea-pages",
    question: "Pick something that has its own page on TEA.",
    answers: [
      { id: "attendance", label: "Attendance", tier: 1 },
      { id: "personal-pdp", label: "Personal PDP", tier: 1 },
      { id: "membership-status", label: "Membership Status", tier: 2 },
      { id: "lec-phases", label: "LEC Phases", tier: 2 },
      { id: "ixp", label: "iXP", tier: 3 },
      { id: "gcp", label: "Good Case Practices", tier: 3 },
    ],
    decoys: [
      { id: "payroll", label: "Payroll" },
      { id: "flight-booking", label: "Flight Booking" },
      { id: "exam-results", label: "Exam Results" },
      { id: "visa-tracker", label: "Visa Tracker" },
    ],
    fact: "Member Development on TEA covers Personal PDP, Membership Status, Leadership, LEC Phases, iXP, Good Case Practices and Attendance.",
  },
  {
    id: "quarter-one",
    question: "Pick a month in the first quarter (Q1) of the AIESEC year.",
    answers: [
      { id: "march", label: "March", tier: 1 },
      { id: "april", label: "April", tier: 2 },
      { id: "february", label: "February", tier: 3 },
    ],
    decoys: [
      { id: "january", label: "January" },
      { id: "may", label: "May" },
      { id: "august", label: "August" },
      { id: "november", label: "November" },
    ],
    fact: "The AIESEC year starts in February: Q1 is February to April, Q2 May to July, Q3 August to October and Q4 November to January.",
  },
  {
    id: "quarter-four",
    question: "Pick a month in the last quarter (Q4) of the AIESEC year.",
    answers: [
      { id: "december", label: "December", tier: 1 },
      { id: "november", label: "November", tier: 2 },
      { id: "january", label: "January", tier: 3 },
    ],
    decoys: [
      { id: "october", label: "October" },
      { id: "february", label: "February" },
      { id: "september", label: "September" },
      { id: "june", label: "June" },
    ],
    fact: "Q4 runs November to January, so the AIESEC year ends in January and a new one starts in February.",
  },
  {
    id: "runner-obstacles",
    question: "Pick something the AIESEC Runner has to get past on the way to their exchange.",
    answers: [
      { id: "luggage", label: "Luggage", tier: 1 },
      { id: "planes", label: "Planes", tier: 2 },
      { id: "passports", label: "Passports", tier: 3 },
    ],
    decoys: [
      { id: "taxis", label: "Taxis" },
      { id: "laptops", label: "Laptops" },
      { id: "coffee-cups", label: "Coffee cups" },
      { id: "traffic-cones", label: "Traffic cones" },
    ],
    fact: "In AIESEC Runner you jump the luggage and passports and duck under the planes.",
  },
];
