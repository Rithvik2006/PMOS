// What each column of an HR sheet can feed when importing profiles, how
// columns are recognised from their headers, and how raw cell values are
// cleaned up. Shared by the upload screen (browser) and the server actions.

export const CORE_FIELDS = {
  birth_date: "Birth date",
  college: "College / University",
  area_of_study: "Area of study",
  year_of_studies: "Year of studies",
  recruitment_cycle: "Recruitment cycle",
  exchange: "Been on an exchange",
  alternate_email: "Alternate email",
  countries_visited: "Countries visited",
  nickname: "Nickname",
  instagram: "Instagram",
  tshirt_size: "T-shirt size",
  previous_department: "Previous department",
  previous_role: "Previous role",
  conferences_attended: "Conferences attended",
} as const;
export type CoreField = keyof typeof CORE_FIELDS;

// Where one sheet column goes.
export type ColumnTarget =
  | { kind: "ignore" }
  | { kind: "name" } // matching
  | { kind: "email" } // matching + the person's contact email (JMs) if TEA has none
  | { kind: "match_email" } // matching only, and kept in More details
  | { kind: "phone" } // matching + contact phone
  | { kind: "country_code" }
  | { kind: "status" } // e.g. Active Member / Resigned
  | { kind: "role" } // e.g. GB / MB / VP — shown in the preview
  | { kind: "core"; field: CoreField }
  | { kind: "extra" } // More details: org managers + the person
  | { kind: "sensitive" }; // org managers only

export const TARGET_OPTIONS: { value: string; label: string; target: ColumnTarget }[] = [
  { value: "ignore", label: "Ignore", target: { kind: "ignore" } },
  { value: "name", label: "Full name (matching)", target: { kind: "name" } },
  { value: "email", label: "Main email (matching + contact)", target: { kind: "email" } },
  { value: "match_email", label: "Other email (matching + More details)", target: { kind: "match_email" } },
  { value: "phone", label: "Phone (matching + contact)", target: { kind: "phone" } },
  { value: "country_code", label: "Phone country code", target: { kind: "country_code" } },
  { value: "status", label: "Status (Active / Resigned)", target: { kind: "status" } },
  { value: "role", label: "Role (GB / MB / VP)", target: { kind: "role" } },
  ...(Object.entries(CORE_FIELDS) as [CoreField, string][]).map(([field, label]) => ({
    value: `core:${field}`,
    label: `Profile: ${label}`,
    target: { kind: "core" as const, field },
  })),
  { value: "extra", label: "More details (org managers + the person)", target: { kind: "extra" } },
  { value: "sensitive", label: "Private (org managers only)", target: { kind: "sensitive" } },
];

export function targetValue(t: ColumnTarget): string {
  return t.kind === "core" ? `core:${t.field}` : t.kind;
}
export function targetFromValue(v: string): ColumnTarget {
  return TARGET_OPTIONS.find((o) => o.value === v)?.target ?? { kind: "ignore" };
}

// Recognising a column from its header text. First rule that matches wins;
// anything unrecognised goes to More details (never lost, never public).
const RULES: [RegExp, ColumnTarget][] = [
  [/parent|guardian|undertaking/i, { kind: "sensitive" }],
  [/^\s*full\s*name|^\s*name\s*$/i, { kind: "name" }],
  [/current\s*status|^\s*status/i, { kind: "status" }],
  [/current\s*role|^\s*role\s*$|position/i, { kind: "role" }],
  [/aiesec\s*e-?mail/i, { kind: "email" }],
  [/secondary\s*e-?mail|alternate\s*e-?mail|personal\s*e-?mail/i, { kind: "core", field: "alternate_email" }],
  [/e-?mail/i, { kind: "match_email" }],
  [/country\s*code/i, { kind: "country_code" }],
  [/phone|mobile|whatsapp\s*number|contact\s*number/i, { kind: "phone" }],
  [/birth|d\.?o\.?b/i, { kind: "core", field: "birth_date" }],
  [/universit|college|institut/i, { kind: "core", field: "college" }],
  [/area\s*of\s*study|branch|course|major/i, { kind: "core", field: "area_of_study" }],
  [/year\s*of\s*stud/i, { kind: "core", field: "year_of_studies" }],
  [/recruitment\s*cycle/i, { kind: "core", field: "recruitment_cycle" }],
  [/been\s*on\s*an?\s*exchange/i, { kind: "core", field: "exchange" }],
  [/travell?ed\s*abroad|countries/i, { kind: "core", field: "countries_visited" }],
  [/nick\s*name/i, { kind: "core", field: "nickname" }],
  [/instagram/i, { kind: "core", field: "instagram" }],
  [/t-?\s*shirt/i, { kind: "core", field: "tshirt_size" }],
  [/previous\s*department/i, { kind: "core", field: "previous_department" }],
  [/previous\s*role/i, { kind: "core", field: "previous_role" }],
  [/conference/i, { kind: "core", field: "conferences_attended" }],
  [/^\s*entity\s*$|current\s*department/i, { kind: "ignore" }],
];

export function guessTarget(header: string): ColumnTarget {
  for (const [re, t] of RULES) if (re.test(header)) return t;
  return header.trim() ? { kind: "extra" } : { kind: "ignore" };
}

// A short readable label for a column (headers are often whole questions).
export function columnLabel(header: string): string {
  const h = header.replace(/\s+/g, " ").trim();
  const simplified = h.replace(/^what('?s| is| are) (your |the )?/i, "").replace(/\?$/, "");
  const label = simplified.charAt(0).toUpperCase() + simplified.slice(1);
  return label.length > 60 ? label.slice(0, 57) + "…" : label;
}

// ---------- cleaning values ----------

const EMPTY = /^(-+|\.+|n\/?a|na|nil|none|null|#n\/a|#value!|#ref!|\(blank\))$/i;

export function clean(value: unknown): string {
  const s = String(value ?? "").replace(/\s+/g, " ").trim();
  return EMPTY.test(s) ? "" : s;
}

// Excel stores dates as a day count since 1899-12-30; sheets also contain
// written dates. Returns YYYY-MM-DD, or "" when it isn't a date.
export function toIsoDate(value: unknown): string {
  const s = clean(value);
  if (!s) return "";
  if (/^\d{4,6}(\.\d+)?$/.test(s)) {
    const days = Math.floor(Number(s));
    if (days < 1 || days > 80000) return "";
    const d = new Date(Date.UTC(1899, 11, 30) + days * 86_400_000);
    return d.toISOString().slice(0, 10);
  }
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(s);
  if (iso) return `${iso[1]}-${iso[2].padStart(2, "0")}-${iso[3].padStart(2, "0")}`;
  const dmy = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})$/.exec(s); // Indian day-first
  if (dmy) {
    const year = dmy[3].length === 2 ? `20${dmy[3]}` : dmy[3];
    return `${year}-${dmy[2].padStart(2, "0")}-${dmy[1].padStart(2, "0")}`;
  }
  const parsed = Date.parse(s);
  return Number.isNaN(parsed) ? "" : new Date(parsed).toISOString().slice(0, 10);
}

// Phones arrive as text or as numbers Excel turned into 9.87654321E9.
export function phoneDigits(value: unknown): string {
  const s = clean(value);
  if (!s) return "";
  // Numbers Excel stored as numbers: 9.87654321E9, or 91.0 for a code.
  if (/^\d+(\.\d+)?(e\+?\d+)?$/i.test(s)) return BigInt(Math.round(Number(s))).toString();
  return s.replace(/\D/g, "");
}

// The number as TEA stores it: plain 10 digits for India, +CC otherwise.
export function formatPhone(rawPhone: unknown, rawCountryCode?: unknown): string {
  let digits = phoneDigits(rawPhone);
  if (!digits) return "";
  let cc = phoneDigits(rawCountryCode);
  // A whole phone number typed into the country-code column isn't a code.
  if (cc.length > 4) cc = "";
  if (digits.length > 10 && !cc) {
    cc = digits.slice(0, digits.length - 10);
    digits = digits.slice(-10);
  }
  if (!cc || cc === "91" || cc === "091") return digits.slice(-10);
  return `+${cc.replace(/^0+/, "")} ${digits}`;
}

// For comparing two phone numbers regardless of formatting.
export const phoneKey = (phone: string | null | undefined) => (phone ?? "").replace(/\D/g, "").slice(-10);
export const emailKey = (email: string | null | undefined) => (email ?? "").trim().toLowerCase();
export const nameKey = (name: string | null | undefined) =>
  (name ?? "").toLowerCase().replace(/[^a-z ]/g, " ").replace(/\s+/g, " ").trim();

// "Travelled abroad?" answers like "No" / "Yes" carry no countries.
export function countriesFromAnswer(value: unknown): string {
  const s = clean(value);
  if (!s || /^(no|nope|never|yes|y|n)\.?$/i.test(s)) return "";
  return s.replace(/^yes[,.\s-]*(to\s+)?/i, "").trim();
}

// ---------- one parsed sheet row, as sent to the server ----------

export type MappedRow = {
  rowNumber: number;
  name: string;
  emails: string[]; // everything usable for matching, main email first
  mainEmail: string;
  phone: string; // formatted
  status: string;
  role: string;
  core: Partial<Record<CoreField, string>>;
  extra: Record<string, string>;
  sensitive: Record<string, string>;
};

export function mapRow(rowNumber: number, headers: string[], cells: unknown[], targets: ColumnTarget[]): MappedRow {
  const row: MappedRow = {
    rowNumber,
    name: "",
    emails: [],
    mainEmail: "",
    phone: "",
    status: "",
    role: "",
    core: {},
    extra: {},
    sensitive: {},
  };
  let rawPhone: unknown = "";
  let countryCode: unknown = "";
  targets.forEach((t, i) => {
    const raw = cells[i];
    const value = clean(raw);
    const label = columnLabel(headers[i] ?? `Column ${i + 1}`);
    switch (t.kind) {
      case "name":
        row.name = value;
        break;
      case "email":
        if (value) {
          row.mainEmail = value;
          row.emails.unshift(value);
        }
        break;
      case "match_email":
        if (value) {
          row.emails.push(value);
          row.extra[label] = value;
        }
        break;
      case "phone":
        rawPhone = raw;
        break;
      case "country_code":
        countryCode = raw;
        break;
      case "status":
        row.status = value;
        break;
      case "role":
        row.role = value;
        break;
      case "core": {
        const v =
          t.field === "birth_date"
            ? toIsoDate(raw)
            : t.field === "countries_visited"
              ? countriesFromAnswer(raw)
              : value;
        if (v) row.core[t.field] = v;
        if (t.field === "alternate_email" && v) row.emails.push(v);
        break;
      }
      case "extra":
        if (value) row.extra[label] = /date/i.test(label) ? toIsoDate(raw) || value : value;
        break;
      case "sensitive":
        if (value) row.sensitive[label] = /phone/i.test(label) ? formatPhone(raw) || value : value;
        break;
    }
  });
  row.phone = formatPhone(rawPhone, countryCode);
  row.emails = [...new Set(row.emails.map(emailKey).filter(Boolean))];
  return row;
}

export const isResigned = (status: string) => /resign|left|alumni|inactive|terminated/i.test(status);
