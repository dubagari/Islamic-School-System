export const ADMISSION_PROGRAMS = [
  {
    value: "Arabic",
    label: "Arabic",
    description: "Arabic language, grammar, and conversation.",
  },
  {
    value: "Quranic",
    label: "Quranic",
    description: "Qur'an memorization, tajweed, and revision.",
  },
  {
    value: "Islamiya",
    label: "Islamiya",
    description: "Islamic sciences and foundational studies.",
  },
] as const;

export function formatPrograms(programs?: string[] | null): string {
  return programs && programs.length > 0 ? programs.join(" + ") : "—";
}

export function admissionProgramError(programs: string[]): string | null {
  if (programs.length === 0) return "Select at least one programme.";
  if (programs.length > 2) return "Select at most two programmes.";
  if (programs.includes("Arabic") && programs.includes("Islamiya")) {
    return "Arabic and Islamiya can only be combined with Quranic, not with each other.";
  }
  return null;
}
