export const ADMISSION_PROGRAMS = [
    "Arabic",
    "Quranic",
    "Islamiya",
];

export const ADMISSION_PROGRAM_PAIRS = new Set([
    "Arabic|Quranic",
    "Islamiya|Quranic",
]);

export const isValidAdmissionProgramSelection = (programs) => {
    if (!Array.isArray(programs) || programs.length < 1 || programs.length > 2) {
        return false;
    }

    const unique = new Set(programs);

    if (unique.size !== programs.length) {
        return false;
    }

    if (programs.length === 1) {
        return ADMISSION_PROGRAMS.includes(programs[0]);
    }

    const key = [...unique].sort().join("|");

    return ADMISSION_PROGRAM_PAIRS.has(key);
};
