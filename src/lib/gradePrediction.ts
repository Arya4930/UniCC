import type { AssessmentItem, CourseItem } from "@/types/data/marks";

export type ClassStats = { mean: number; sd: number; count?: number; dataPoints?: number };

export const LOW_DATA_POINTS = 30;

export const getDataPoints = (stats?: ClassStats | null) => stats?.dataPoints ?? stats?.count ?? 0;

// Lower bound of each grade, relative to the class mean and standard deviation
export const getGradeBoundaries = (stats: ClassStats) => {
    const mean = stats.mean || 0;
    const sd = stats.sd || 0;

    return {
        S: Math.min(Math.max(Math.round(mean + 1.5 * sd), 80), 100),
        A: Math.round(mean + 0.5 * sd),
        B: Math.round(mean - 0.5 * sd),
        C: Math.round(mean - 1.0 * sd),
        D: Math.round(mean - 1.5 * sd),
        E: Math.min(Math.round(mean - 2.0 * sd), 50),
    };
};

export const predictGrade = (finalMark: number, stats?: ClassStats | null): string | null => {
    // A single data point (or no spread) can't give meaningful ranges
    if (!stats || getDataPoints(stats) < 2 || !(stats.sd > 0)) return null;

    const boundaries = getGradeBoundaries(stats);
    const match = Object.entries(boundaries).find(([, lower]) => finalMark >= lower);
    return match ? match[0] : "F";
};

// Class statistics only contain finalised marks, so a partial total must not be compared with them.
// Based on validateCourseComponent in backend/src/routes/marks.ts
const getCompleteTotal = (assessments: AssessmentItem[] = []): number | null => {
    const final = assessments[assessments.length - 1];
    // Lab components name their final exam "Final Test"
    if (!["Final Assessment Test", "Final Test"].includes(final?.title)) return null;

    const finalPercent = (parseFloat(final.scoredMark) / parseFloat(final.maxMark)) * 100;
    const weightage = assessments.reduce((sum, a) => sum + parseFloat(a.weightagePercent), 0);
    const total = assessments.reduce((sum, a) => sum + parseFloat(a.weightageMark), 0);

    if (!(finalPercent > 1) || !(Math.abs(weightage - 100) <= 0.01) || !Number.isFinite(total)) return null;
    return total;
};

// Marks are rounded up, same as when they are added to the class statistics
const roundUp = (mark: number) => Math.ceil(Number(mark.toFixed(4)));

export type FinalMark = { classNbr: string; mark: number };

// Final mark out of 100 for a course, or null while any component is still incomplete
export const getFinalMark = (components: CourseItem[]): FinalMark | null => {
    const theoryOnly = components.find((c) => c.courseType === "Theory Only");
    if (theoryOnly) {
        const total = getCompleteTotal(theoryOnly.assessments);
        return total === null ? null : { classNbr: theoryOnly.classNbr, mark: roundUp(total) };
    }

    const theory = components.find((c) => c.courseType === "Embedded Theory");
    const lab = components.find((c) => c.courseType === "Embedded Lab");
    if (!theory || !lab) return null;

    const theoryTotal = getCompleteTotal(theory.assessments);
    const labTotal = getCompleteTotal(lab.assessments);
    const theoryCredits = Number(theory.credits);
    const labCredits = Number(lab.credits);
    if (theoryTotal === null || labTotal === null || !(theoryCredits > 0) || !(labCredits > 0)) return null;

    const mark = (theoryTotal * theoryCredits + labTotal * labCredits) / (theoryCredits + labCredits);
    return { classNbr: theory.classNbr, mark: roundUp(mark) };
};
