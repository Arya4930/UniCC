import { useEffect, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";
import { API_BASE } from "../Main";
import { LOW_DATA_POINTS, getDataPoints, getFinalMark, predictGrade } from "@/lib/gradePrediction";
import type { ClassStats, FinalMark } from "@/lib/gradePrediction";
import type { CourseItem } from "@/types/data/marks";

const normalizeCourseCode = (courseCode) => courseCode?.slice(0, 8) ?? "";
const gradePointMap = {
    S: 10,
    A: 9,
    B: 8,
    C: 7,
    D: 6,
    E: 5,
    F: 0,
    N: 0,
    N1: 0,
    N2: 0,
    N3: 0,
    N4: 0
};

const getFinalMarks = (marks: CourseItem[] = []) => {
    const components: Record<string, CourseItem[]> = {};
    marks.forEach((course) => {
        (components[normalizeCourseCode(course.courseCode)] ??= []).push(course);
    });

    const finalMarks: Record<string, FinalMark> = {};
    Object.entries(components).forEach(([code, courses]) => {
        const finalMark = getFinalMark(courses);
        if (finalMark) finalMarks[code] = finalMark;
    });
    return finalMarks;
};

export default function CGPAPredictor({ data, attendance, marks }) {
    const [predictedGrades, setPredictedGrades] = useState({});
    const [extraSemesters, setExtraSemesters] = useState<Array<{ id: number; credits: string; gpa: string }>>([]);
    const [showGradedCredits, setShowGradedCredits] = useState(false);
    // undefined = still loading, null = no statistics available for the class
    const [classStats, setClassStats] = useState<Record<string, ClassStats | null>>({});

    const finalMarks = getFinalMarks(marks);
    const classIds = Object.values(finalMarks).map((m) => m.classNbr).join(",");

    useEffect(() => {
        if (!classIds) return;
        const controller = new AbortController();

        classIds.split(",").forEach(async (classId) => {
            let stats: ClassStats | null = null;
            try {
                const response = await fetch(
                    `${API_BASE}/api/attendance/marks?classId=${encodeURIComponent(classId)}`,
                    { signal: controller.signal }
                );
                if (response.ok) stats = await response.json();
            } catch (error) {
                if (!controller.signal.aborted) console.error("Error fetching class statistics:", error);
            }
            if (!controller.signal.aborted) setClassStats((prev) => ({ ...prev, [classId]: stats }));
        });

        return () => controller.abort();
    }, [classIds]);

    const getEstimate = (courseCode: string) => {
        const finalMark = finalMarks[courseCode];
        if (!finalMark) return null;
        const stats = classStats[finalMark.classNbr];
        return {
            loading: stats === undefined,
            grade: predictGrade(finalMark.mark, stats),
            mark: finalMark.mark,
            dataPoints: getDataPoints(stats)
        };
    };

    type CurrentCourse = { courseCode: string; courseTitle: string; credits: number; graded: boolean };

    // Merge entries that share a course code (e.g. embedded theory + lab) into one course
    const mergedCourses = attendance
        .filter((a) => a.courseTitle !== "")
        .reduce((acc: Record<string, CurrentCourse>, a) => {
            const code = normalizeCourseCode(a.courseCode);
            const credits = parseFloat(a.credits) || 0;

            if (acc[code]) {
                acc[code].credits += credits;
            } else {
                const isEmbedded = /embedded/i.test(a.courseType ?? "");
                acc[code] = {
                    courseCode: code,
                    courseTitle: isEmbedded ? `${a.courseTitle} (Embedded)` : a.courseTitle,
                    credits,
                    graded: a.category !== "Non-graded Core Requirement"
                };
            }
            return acc;
        }, {});

    const curr: CurrentCourse[] = Object.values(mergedCourses);

    const allSemesterGrades = Object.values(data?.grades || {}) as Array<{
        grades?: Array<{ courseCode?: string; grade?: string; graded?: boolean; credits?: string | number }>
    } | null>;

    if (allSemesterGrades.some((semester) => !semester?.grades?.every((course) => course.courseCode && course.graded !== undefined && course.credits !== undefined))) {
        return (
            <div className="flex items-center justify-center text-center">
                <p className="text-sm text-red-500">
                    CGPA predictor has changed, please reload "Academic Credits" for new data/fields to access predictor again
                </p>
            </div>
        );
    }

    const getNumberInputValue = (value) => {
        const parsedValue = Number(value);
        return Number.isFinite(parsedValue) && parsedValue > 0 ? parsedValue : 0;
    };

    const isFailGrade = (grade) => grade === "F" || grade?.startsWith("N");
    const toOption = (grade) => isFailGrade(grade) ? "F" : grade;
    const getGradePoint = (grade) => gradePointMap[grade] ?? 0;
    const getRank = (grade) => isFailGrade(grade) ? 0 : 1 + getGradePoint(grade);

    const getContribution = ({ grade, credits, graded }) => {
        const countsInGpa = graded && gradePointMap[grade] !== undefined;
        return {
            earned: isFailGrade(grade) ? 0 : credits,
            graded: countsInGpa ? credits : 0,
            points: countsInGpa ? credits * getGradePoint(grade) : 0
        };
    };

    const getCurrSemesterId = () => {
        try {
            return JSON.parse(localStorage.getItem("settings") || "{}").currSemesterID ?? null;
        } catch {
            return null;
        }
    };
    const currSemesterId = getCurrSemesterId();

    const currentCodes = new Set(curr.map((c) => c.courseCode));
    const semesterEntries = Object.entries(data?.grades || {}) as Array<[string, {
        grades?: Array<{ courseCode?: string; grade?: string; graded?: boolean; credits?: string | number }>
    } | null]>;

    type Attempt = { grade: string; credits: number; graded: boolean };
    const history: Record<string, Attempt> = {};    // everything before this semester
    const published: Record<string, Attempt> = {};  // this semester's grades, if already out

    semesterEntries.forEach(([key, semester]) => {
        (semester?.grades || []).forEach((course) => {
            const code = normalizeCourseCode(course.courseCode);
            const { grade } = course;
            if (!code || !grade) return;

            const attempt = {
                grade,
                credits: getNumberInputValue(course.credits),
                graded: course.graded !== false
            };
            const pool = key === currSemesterId && currentCodes.has(code) ? published : history;
            if (!pool[code] || getRank(grade) >= getRank(pool[code].grade)) {
                pool[code] = attempt;
            }
        });
    });

    const gradePool = Object.fromEntries(
        Object.entries(published).map(([code, attempt]) => [code, attempt.grade])
    );

    const current = { earned: 0, graded: 0, points: 0 };
    Object.values(history).forEach((course) => {
        const c = getContribution(course);
        current.earned += c.earned;
        current.graded += c.graded;
        current.points += c.points;
    });

    const currentCredits = current.earned;
    const currentCgpa = current.graded > 0 ? current.points / current.graded : 0;
    const SemestersCompleted = Object.values(data?.grades || {}).filter(Boolean).length;

    // Add this semester on top of the pre-semester totals
    const predicted = { ...current };
    let semesterPoints = 0;
    let semesterCredits = 0;

    curr.forEach((course, idx) => {
        const key = `${course.courseCode}-${idx}`;
        const grade = predictedGrades[key] || gradePool[course.courseCode] || (course.graded ? getEstimate(course.courseCode)?.grade || "A" : "P");
        const next = getContribution({ ...course, grade });

        semesterPoints += next.points;
        semesterCredits += next.graded;

        // A backlog from an earlier semester gets replaced by this attempt
        const old = history[course.courseCode]
            ? getContribution(history[course.courseCode])
            : { earned: 0, graded: 0, points: 0 };

        predicted.earned += next.earned - old.earned;
        predicted.graded += next.graded - old.graded;
        predicted.points += next.points - old.points;
    });

    extraSemesters.forEach((semester) => {
        const credits = getNumberInputValue(semester.credits);
        const gpa = getNumberInputValue(semester.gpa);
        predicted.earned += credits;
        predicted.graded += credits;
        predicted.points += credits * gpa;
    });

    const predictedTotalCredits = predicted.earned;
    const predictedGpa = semesterCredits > 0 ? semesterPoints / semesterCredits : 0;
    const predictedCgpa = predicted.graded > 0 ? predicted.points / predicted.graded : 0;

    const handleAddSemester = () => {
        setExtraSemesters((prev) => {
            const nextId = Math.max(0, ...prev.map((semester) => semester.id)) + 1;
            return [
                ...prev,
                { id: nextId, credits: "", gpa: "" }
            ];
        });
    };

    const handleSemesterChange = (id, field, value) => {
        setExtraSemesters((prev) => prev.map((semester) => (
            semester.id === id
                ? { ...semester, [field]: value }
                : semester
        )));
    };

    const handleRemoveSemester = (id) => {
        setExtraSemesters((prev) => prev.filter((semester) => semester.id !== id));
    };

    return (
        <div className="col-span-full p-3 rounded-lg shadow bg-white dark:bg-slate-800 midnight:bg-black">
            <div className="mb-2 text-center">
                <span className="text-lg font-semibold dark:text-green-400">
                    Predict CGPA
                </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 mb-5">
                <div className="rounded-lg border border-blue-200 dark:border-blue-800 midnight:border-blue-900 p-3 bg-blue-50 dark:bg-blue-950/40 midnight:bg-blue-950/20">
                    <p className="text-xs text-blue-700 dark:text-blue-300">Current CGPA</p>
                    <p className="text-xl font-bold text-blue-800 dark:text-blue-200">{currentCgpa.toFixed(2)}</p>
                </div>
                <button
                    type="button"
                    onClick={() => setShowGradedCredits((prev) => !prev)}
                    aria-pressed={showGradedCredits}
                    className="text-left cursor-pointer rounded-lg border border-gray-200 dark:border-slate-700 midnight:border-gray-800 p-3 transition-colors hover:bg-gray-50 dark:hover:bg-slate-700/50 midnight:hover:bg-gray-900"
                >
                    <p className="text-xs text-gray-600 dark:text-gray-300 midnight:text-gray-400">
                        {showGradedCredits ? "Current Graded Credits" : "Current Credits"}
                    </p>
                    <p className="text-xl font-bold text-gray-900 dark:text-gray-100 midnight:text-gray-200">
                        {(showGradedCredits ? current.graded : currentCredits).toFixed(1)}
                    </p>
                </button>
                <button
                    type="button"
                    onClick={() => setShowGradedCredits((prev) => !prev)}
                    aria-pressed={showGradedCredits}
                    className="text-left cursor-pointer rounded-lg border border-gray-200 dark:border-slate-700 midnight:border-gray-800 p-3 transition-colors hover:bg-gray-50 dark:hover:bg-slate-700/50 midnight:hover:bg-gray-900"
                >
                    <p className="text-xs text-gray-600 dark:text-gray-300 midnight:text-gray-400">
                        {showGradedCredits ? "Predicted Graded Credits" : "Predicted Credits"}
                    </p>
                    <p className="text-xl font-bold text-gray-900 dark:text-gray-100 midnight:text-gray-200">
                        {(showGradedCredits ? predicted.graded : predictedTotalCredits).toFixed(1)}
                    </p>
                </button>
                <div className="rounded-lg border border-gray-200 dark:border-slate-700 midnight:border-gray-800 p-3">
                    <p className="text-xs text-gray-600 dark:text-gray-300 midnight:text-gray-400">Predicted GPA</p>
                    <p className="text-xl font-bold text-gray-900 dark:text-gray-100 midnight:text-gray-200">{predictedGpa.toFixed(2)}</p>
                </div>
                <div className="rounded-lg border border-green-200 dark:border-green-800 midnight:border-green-900 p-3 bg-green-50 dark:bg-green-950/40 midnight:bg-green-950/20">
                    <p className="text-xs text-green-700 dark:text-green-300">Predicted CGPA</p>
                    <p className="text-xl font-bold text-green-800 dark:text-green-200">{predictedCgpa.toFixed(2)}</p>
                </div>
            </div>

            <div className="mb-5 rounded-lg border border-gray-200 dark:border-slate-700 midnight:border-gray-800 p-4">
                <div className="flex flex-col text-center items-center gap-3 mb-3">
                    <div className="mb-2 text-center justify-center">
                        <span className="text-lg font-semibold dark:text-green-400">
                            Per Sem Predictor
                        </span>
                    </div>
                    <button
                        type="button"
                        onClick={handleAddSemester}
                        className="inline-flex items-center justify-center gap-2 rounded-md bg-blue-600 px-3 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-700"
                    >
                        <Plus className="h-4 w-4" />
                        Add Sem
                    </button>
                </div>

                <AnimatePresence initial={false}>
                    {extraSemesters.length > 0 && (
                        <motion.div
                            key="extra-semesters"
                            initial={{ opacity: 0, height: 0 }}
                            animate={{ opacity: 1, height: "auto" }}
                            exit={{ opacity: 0, height: 0 }}
                            transition={{ duration: 0.2, ease: "easeOut" }}
                            className="overflow-hidden"
                        >
                            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                                <AnimatePresence initial={false}>
                                    {extraSemesters.map((semester, idx) => (
                                        <motion.div
                                            key={semester.id}
                                            layout
                                            initial={{ opacity: 0, y: -10, scale: 0.98 }}
                                            animate={{ opacity: 1, y: 0, scale: 1 }}
                                            exit={{ opacity: 0, y: -8, scale: 0.98 }}
                                            transition={{ duration: 0.2, ease: "easeOut" }}
                                            className="rounded-lg border border-gray-200 dark:border-slate-700 midnight:border-gray-800 p-3"
                                        >
                                            <div className="flex items-center justify-between gap-2 mb-3">
                                                <p className="text-sm font-medium text-gray-900 dark:text-gray-100 midnight:text-gray-100">
                                                    Semester {SemestersCompleted + idx + 2}
                                                </p>
                                                <button
                                                    type="button"
                                                    onClick={() => handleRemoveSemester(semester.id)}
                                                    aria-label={`Remove semester ${SemestersCompleted + idx + 1}`}
                                                    className="inline-flex h-8 w-8 items-center justify-center rounded-md text-red-600 transition-colors hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/40 midnight:hover:bg-red-950/30"
                                                >
                                                    <Trash2 className="h-4 w-4" />
                                                </button>
                                            </div>
                                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                                <label className="text-sm text-gray-700 dark:text-gray-300 midnight:text-gray-300">
                                                    Credits
                                                    <input
                                                        type="text"
                                                        inputMode="decimal"
                                                        value={semester.credits}
                                                        onChange={(e) => handleSemesterChange(semester.id, "credits", e.target.value)}
                                                        placeholder="Credits"
                                                        className="mt-1 w-full rounded-md border border-gray-300 dark:border-slate-600 midnight:border-gray-700 bg-white dark:bg-slate-900 midnight:bg-black px-3 py-2 text-sm text-gray-900 dark:text-gray-100 midnight:text-gray-100"
                                                    />
                                                </label>
                                                <label className="text-sm text-gray-700 dark:text-gray-300 midnight:text-gray-300">
                                                    GPA
                                                    <input
                                                        type="text"
                                                        inputMode="decimal"
                                                        value={semester.gpa}
                                                        onChange={(e) => handleSemesterChange(semester.id, "gpa", e.target.value)}
                                                        placeholder="GPA"
                                                        className="mt-1 w-full rounded-md border border-gray-300 dark:border-slate-600 midnight:border-gray-700 bg-white dark:bg-slate-900 midnight:bg-black px-3 py-2 text-sm text-gray-900 dark:text-gray-100 midnight:text-gray-100"
                                                    />
                                                </label>
                                            </div>
                                        </motion.div>
                                    ))}
                                </AnimatePresence>
                            </div>
                        </motion.div>
                    )}
                </AnimatePresence>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 2xl:grid-cols-3 gap-4">
                {curr.map((course, idx) => {
                    const key = `${course.courseCode}-${idx}`;
                    const matchedGrade = gradePool[normalizeCourseCode(course.courseCode)];
                    const estimate = matchedGrade ? null : getEstimate(course.courseCode);
                    const selectedGrade = predictedGrades[key] || matchedGrade || estimate?.grade || "A";
                    return (
                        <div
                            key={key}
                            className={`h-full rounded-lg border p-4 flex flex-col gap-3 ${matchedGrade
                                ? "border-gray-200 bg-gray-100 text-gray-500 dark:border-slate-700 dark:bg-slate-900 midnight:border-gray-800 midnight:bg-gray-950"
                                : "border-gray-200 dark:border-slate-700 midnight:border-gray-800"
                                }`}
                        >
                            <div>
                                <p className={`font-medium text-sm sm:text-base ${matchedGrade
                                    ? "text-gray-500 dark:text-gray-400 midnight:text-gray-500"
                                    : "text-gray-900 dark:text-gray-100 midnight:text-gray-100"
                                    }`}>
                                    {course.courseCode} - {course.courseTitle}
                                </p>
                                <p className="text-xs text-gray-600 dark:text-gray-300 midnight:text-gray-400 mt-1">
                                    Credits: {course.credits}
                                </p>
                            </div>

                            {course.graded && (
                                <>
                                    <div className="flex items-center gap-2 mt-auto">
                                        <label htmlFor={`grade-${key}`} className="text-sm text-gray-700 dark:text-gray-300 midnight:text-gray-300">
                                            Grade
                                        </label>
                                        <select
                                            id={`grade-${key}`}
                                            value={toOption(selectedGrade)}
                                            onChange={(e) => {
                                                const value = e.target.value;
                                                setPredictedGrades((prev) => ({
                                                    ...prev,
                                                    [key]: value
                                                }));
                                            }}
                                            className="rounded-md border border-gray-300 dark:border-slate-600 midnight:border-gray-700 bg-white dark:bg-slate-900 midnight:bg-black px-3 py-1.5 text-sm text-gray-900 dark:text-gray-100 midnight:text-gray-100 disabled:cursor-not-allowed disabled:bg-gray-200 disabled:text-gray-500 dark:disabled:bg-slate-800 dark:disabled:text-gray-400 midnight:disabled:bg-gray-900 midnight:disabled:text-gray-500"
                                        >
                                            <option value="S">S (10)</option>
                                            <option value="A">A (9)</option>
                                            <option value="B">B (8)</option>
                                            <option value="C">C (7)</option>
                                            <option value="D">D (6)</option>
                                            <option value="E">E (5)</option>
                                            <option value="F">F/N (0)</option>
                                        </select>
                                    </div>
                                    {estimate?.loading && (
                                        <p className="text-xs text-gray-600 dark:text-gray-400 midnight:text-gray-400">
                                            Estimating grade from class data...
                                        </p>
                                    )}
                                    {estimate?.grade && (
                                        <p className={`text-xs ${estimate.dataPoints <= LOW_DATA_POINTS
                                            ? "text-red-600 dark:text-red-400 midnight:text-red-400"
                                            : "text-gray-600 dark:text-gray-400 midnight:text-gray-400"
                                            }`}>
                                            Estimated grade: {estimate.grade} ({estimate.mark}/100, {estimate.dataPoints} datapoints{estimate.dataPoints <= LOW_DATA_POINTS ? ", may be unreliable" : ""})
                                        </p>
                                    )}
                                    {matchedGrade && toOption(selectedGrade) === toOption(matchedGrade) && (
                                        <p className="text-xs text-gray-600 dark:text-gray-400 midnight:text-gray-400">
                                            Published grade: {matchedGrade}
                                        </p>
                                    )}
                                    {matchedGrade && toOption(selectedGrade) !== toOption(matchedGrade) && (
                                        <p className="text-xs text-blue-600 dark:text-blue-400 midnight:text-blue-400">
                                            Overridden from {matchedGrade} to {selectedGrade}
                                        </p>
                                    )}
                                </>
                            )}
                        </div>
                    );
                })}
            </div>
        </div>
    );
}
