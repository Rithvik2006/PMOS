import { normalize } from "./normalize";

const positions = new Map([
  ["president", "President"], ["lcp", "President"], ["local committee president", "President"],
  ["vp", "Vice President"], ["lcvp", "Vice President"], ["vice president", "Vice President"],
  ["local committee vice president", "Vice President"], ["eb", "Vice President"],
  ["team leader", "Team Leader"], ["tl", "Team Leader"], ["senior manager", "Team Leader"], ["mb", "Team Leader"],
  ["manager", "Manager"], ["pm manager", "Manager"], ["junior manager", "Team Member"], ["gb", "Team Member"],
  ["team member", "Team Member"],
  ["ocp", "Organizing Committee President"], ["organizing committee president", "Organizing Committee President"],
  ["ocvp", "Organizing Committee Vice President"], ["organizing committee vice president", "Organizing Committee Vice President"],
  ["mc", "Member Committee"], ["member committee", "Member Committee"],
  ["none", "No position selected"], ["not applying", "No position selected"], ["na", "No position selected"], ["no position selected", "No position selected"],
].map(([alias, label]) => [normalize(alias), label]));

export function leadershipPosition(value: string) {
  return positions.get(normalize(value)) ?? "";
}
