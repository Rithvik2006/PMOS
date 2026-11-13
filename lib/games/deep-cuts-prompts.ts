import "server-only";

// The prompt pool for AIESEC Deep Cuts. Server-only: which options are
// right must not reach the browser before the player taps them.
//
// Each prompt has several right answers (`answers`) and some wrong ones
// (`decoys`), shown together on one board. Ids are stored in players' rows:
// keep them lowercase letters, digits and dashes, and don't rename one once
// it's live. To add a prompt, append it here; it joins the daily rotation by
// itself. More decoys make a prompt harder.

export type DeepCutsPrompt = {
  id: string;
  question: string;
  answers: { id: string; label: string }[];
  decoys: { id: string; label: string }[];
  fact: string;
};

export const DEEP_CUTS_PROMPTS: DeepCutsPrompt[] = [
  // ---- AIESEC, the organisation ----
  {
    id: "founding-countries",
    question: "Which countries' students founded AIESEC in 1948?",
    answers: [
      { id: "france", label: "France" },
      { id: "netherlands", label: "Netherlands" },
      { id: "sweden", label: "Sweden" },
      { id: "belgium", label: "Belgium" },
      { id: "denmark", label: "Denmark" },
      { id: "norway", label: "Norway" },
      { id: "finland", label: "Finland" },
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
    question: "Which of these are AIESEC's values?",
    answers: [
      { id: "activating-leadership", label: "Activating Leadership" },
      { id: "striving-for-excellence", label: "Striving for Excellence" },
      { id: "living-diversity", label: "Living Diversity" },
      { id: "demonstrating-integrity", label: "Demonstrating Integrity" },
      { id: "enjoying-participation", label: "Enjoying Participation" },
      { id: "acting-sustainably", label: "Acting Sustainably" },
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
    question: "Which of these are the leadership qualities AIESEC develops?",
    answers: [
      { id: "world-citizen", label: "World Citizen" },
      { id: "self-aware", label: "Self Aware" },
      { id: "solution-oriented", label: "Solution Oriented" },
      { id: "empowering-others", label: "Empowering Others" },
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
    question: "Which of these are AIESEC's exchange products?",
    answers: [
      { id: "global-volunteer", label: "Global Volunteer" },
      { id: "global-talent", label: "Global Talent" },
      { id: "global-teacher", label: "Global Teacher" },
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
    question: "AIESEC began as the initials of a French name. Which of these words are in it?",
    answers: [
      { id: "internationale", label: "Internationale" },
      { id: "association", label: "Association" },
      { id: "etudiants", label: "Étudiants" },
      { id: "economiques", label: "Économiques" },
      { id: "sciences", label: "Sciences" },
      { id: "commerciales", label: "Commerciales" },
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
    question: "Which of these are true about AIESEC?",
    answers: [
      { id: "founded-1948", label: "It was founded in 1948" },
      { id: "youth-run", label: "It is run by young people" },
      { id: "not-for-profit", label: "It is a not-for-profit" },
      { id: "non-political", label: "It is non-political" },
      { id: "hq-montreal", label: "Its global office is in Montreal" },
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
    question: "Which of these are true about how AIESEC began?",
    answers: [
      { id: "after-ww2", label: "It started after the Second World War" },
      { id: "seven-countries", label: "Students from seven countries founded it" },
      { id: "economics-students", label: "It began with economics and business students" },
      { id: "french-name", label: "Its name was originally French" },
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
    question: "Which of these are AIESEC's regions?",
    answers: [
      { id: "asia-pacific", label: "Asia Pacific" },
      { id: "europe", label: "Europe" },
      { id: "americas", label: "Americas" },
      { id: "middle-east-africa", label: "Middle East and Africa" },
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
    question: "Which of these are stages an AIESEC exchange goes through, from signing up to coming home?",
    answers: [
      { id: "applied", label: "Applied" },
      { id: "accepted", label: "Accepted" },
      { id: "approved", label: "Approved" },
      { id: "realized", label: "Realized" },
      { id: "finished", label: "Finished" },
      { id: "completed", label: "Completed" },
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
    question: "Which of these abbreviations are expanded correctly?",
    answers: [
      { id: "lc", label: "LC = Local Committee" },
      { id: "lcp", label: "LCP = Local Committee President" },
      { id: "igv", label: "iGV = Incoming Global Volunteer" },
      { id: "mc", label: "MC = Member Committee" },
      { id: "ai", label: "AI = AIESEC International" },
      { id: "ogta", label: "oGTa = Outgoing Global Talent" },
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
    question: "Which of these are the first five Global Goals (SDGs 1 to 5)?",
    answers: [
      { id: "no-poverty", label: "No Poverty" },
      { id: "zero-hunger", label: "Zero Hunger" },
      { id: "quality-education", label: "Quality Education" },
      { id: "good-health", label: "Good Health and Well-being" },
      { id: "gender-equality", label: "Gender Equality" },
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
    question: "Which of these Global Goals are numbered between 6 and 12?",
    answers: [
      { id: "clean-water", label: "Clean Water and Sanitation" },
      { id: "clean-energy", label: "Affordable and Clean Energy" },
      { id: "decent-work", label: "Decent Work and Economic Growth" },
      { id: "sustainable-cities", label: "Sustainable Cities and Communities" },
      { id: "reduced-inequalities", label: "Reduced Inequalities" },
      { id: "responsible-consumption", label: "Responsible Consumption and Production" },
      { id: "industry-innovation", label: "Industry, Innovation and Infrastructure" },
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
    question: "Which of these are the last five Global Goals (SDGs 13 to 17)?",
    answers: [
      { id: "climate-action", label: "Climate Action" },
      { id: "life-below-water", label: "Life Below Water" },
      { id: "life-on-land", label: "Life on Land" },
      { id: "peace-justice", label: "Peace, Justice and Strong Institutions" },
      { id: "partnerships", label: "Partnerships for the Goals" },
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
    question: "Which of these are real Global Goals?",
    answers: [
      { id: "zero-hunger", label: "Zero Hunger" },
      { id: "quality-education", label: "Quality Education" },
      { id: "decent-work", label: "Decent Work and Economic Growth" },
      { id: "life-below-water", label: "Life Below Water" },
      { id: "partnerships", label: "Partnerships for the Goals" },
      { id: "industry-innovation", label: "Industry, Innovation and Infrastructure" },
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
    question: "Which of these are front office departments in AIESEC in Bengaluru?",
    answers: [
      { id: "igv", label: "iGV" },
      { id: "ogv", label: "oGV" },
      { id: "igta", label: "iGTa" },
      { id: "ogta", label: "oGTa" },
      { id: "igte", label: "iGTe" },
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
    question: "Which of these departments in AIESEC in Bengaluru do not run exchanges themselves?",
    answers: [
      { id: "marketing", label: "Marketing" },
      { id: "people-management", label: "People Management" },
      { id: "business-development", label: "Business Development" },
      { id: "finance-legalities", label: "Finance & Legalities" },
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
    question: "Which of these departments bring people to India on exchange?",
    answers: [
      { id: "igv", label: "iGV" },
      { id: "igta", label: "iGTa" },
      { id: "igte", label: "iGTe" },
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
    question: "Which of these are roles someone can have on TEA?",
    answers: [
      { id: "junior-manager", label: "Junior Manager" },
      { id: "senior-manager", label: "Senior Manager" },
      { id: "vice-president", label: "Vice President" },
      { id: "lcp", label: "LCP" },
      { id: "pm-manager", label: "PM Manager" },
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
    question: "Which of these are kinds of engagement a Senior Manager logs on TEA?",
    answers: [
      { id: "o2o", label: "O2O" },
      { id: "team-meet", label: "Team Meet" },
      { id: "synergy-meet", label: "Synergy Meet" },
      { id: "chill-space", label: "Chill Space" },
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
    question: "Which of these have their own page on TEA?",
    answers: [
      { id: "attendance", label: "Attendance" },
      { id: "personal-pdp", label: "Personal PDP" },
      { id: "membership-status", label: "Membership Status" },
      { id: "lec-phases", label: "LEC Phases" },
      { id: "ixp", label: "iXP" },
      { id: "gcp", label: "Good Case Practices" },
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
    question: "Which of these months are in the first quarter (Q1) of the AIESEC year?",
    answers: [
      { id: "march", label: "March" },
      { id: "april", label: "April" },
      { id: "february", label: "February" },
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
    question: "Which of these months are in the last quarter (Q4) of the AIESEC year?",
    answers: [
      { id: "december", label: "December" },
      { id: "november", label: "November" },
      { id: "january", label: "January" },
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
    question: "Which of these does the AIESEC Runner have to get past on the way to their exchange?",
    answers: [
      { id: "luggage", label: "Luggage" },
      { id: "planes", label: "Planes" },
      { id: "passports", label: "Passports" },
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
