import { readResponseWorkbook } from "@/lib/response-workbook";
import { identityHeader, MES_QUESTIONS, normalize } from "./model";

export async function readMesWorkbook(file: File, allowIdentity: boolean) {
  const { columns, body, sheet } = await readResponseWorkbook(file);
  const find = (pattern: RegExp) => columns.find(([, value]) => pattern.test(value))?.[0] ?? "";
  const identities = columns.filter(([, value]) => identityHeader.test(value)).map(([key]) => key);
  const name = find(/^(?:what is your name\??|(?:respondent |member |full )?name)$/i);
  const email = find(/e-?mail/i);
  const department = find(/^(?:department|what is your current department\??|current department)$/i);
  const role = find(/^(?:role|what is your current role in AIESEC\??|current role)$/i);
  const team = find(/^(?:team|team name|what is your current team\??)$/i);
  if (!department || !role) throw new Error("The worksheet needs department and role columns.");
  const questions = new Map(MES_QUESTIONS.map((q) => [normalize(q.label), q.key]));
  const supported = columns.flatMap(([key, header]) => {
    const question = questions.get(normalize(header));
    return question ? [[key, question] as const] : [];
  });
  const named = body.some((row) => identities.some((key) => Boolean(row[key])));
  if (named && !allowIdentity) {
    throw new Error("This worksheet contains identifiers. Ask an Administrator, the VP PM, or the LCP to import it, or use an anonymous copy.");
  }
  if (!supported.some(([, key]) => MES_QUESTIONS.some((q) => q.key === key && q.kind !== "text"))) {
    throw new Error("No supported MES questions were found in this worksheet.");
  }
  const responses = body.filter((row) => row[department] || row[role] || supported.some(([source]) => row[source]));
  if (!responses.length || responses.length > 2000) throw new Error("The extractor supports 1 to 2,000 response rows.");
  return {
    named, sheet,
    questionOrder: supported.map(([, key]) => key),
    rows: responses.map((row) => ({
      department: row[department] ?? "", team: row[team] ?? "", role: row[role] ?? "",
      name: row[name] ?? "", email: row[email] ?? "",
      answers: Object.fromEntries(supported.flatMap(([source, key]) => row[source] ? [[key, row[source]]] : [])),
    })),
  };
}
