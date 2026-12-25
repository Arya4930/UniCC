"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = __importDefault(require("express"));
const VTOPClient_1 = __importDefault(require("../lib/clients/VTOPClient"));
const cheerio = __importStar(require("cheerio"));
const url_1 = require("url");
const router = express_1.default.Router();
/**
 * @openapi
 * /api/all-grades:
 *   post:
 *     tags:
 *       - Academics
 *     summary: Fetch complete semester-wise grade history with detailed breakdown
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - cookies
 *               - authorizedID
 *               - csrf
 *             properties:
 *               cookies:
 *                 oneOf:
 *                   - type: string
 *                   - type: array
 *                     items:
 *                       type: string
 *               authorizedID:
 *                 type: string
 *                 example: 24BCE1234
 *               csrf:
 *                 type: string
 *                 example: a1b2c3d4e5
 *     responses:
 *       200:
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 grades:
 *                   type: object
 *                   additionalProperties:
 *                     type: object
 *                     nullable: true
 *                     properties:
 *                       gpa:
 *                         type: string
 *                         example: "8.72"
 *                       grades:
 *                         type: array
 *                         items:
 *                           type: object
 *                           properties:
 *                             slNo:
 *                               type: string
 *                             courseCode:
 *                               type: string
 *                             courseTitle:
 *                               type: string
 *                             courseType:
 *                               type: string
 *                             grandTotal:
 *                               type: string
 *                             grade:
 *                               type: string
 *                             courseId:
 *                               type: string
 *                               nullable: true
 *                             range:
 *                               type: object
 *                               nullable: true
 *                             details:
 *                               type: array
 *                               nullable: true
 *                               items:
 *                                 type: object
 *       500:
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 error:
 *                   type: string
 *                   example: Internal server error
 */
router.post("/", async (req, res) => {
    try {
        const { cookies, authorizedID, csrf } = req.body;
        const cookieHeader = Array.isArray(cookies) ? cookies.join("; ") : cookies;
        if (!csrf || !authorizedID)
            throw new Error("Cannot find _csrf or authorizedID");
        let startYear = 2024;
        if (typeof authorizedID === "string") {
            startYear = parseInt(authorizedID.slice(0, 2), 10) + 2000;
        }
        const currentYear = new Date().getFullYear();
        const semesters = [];
        for (let year = startYear; year <= currentYear; year++) {
            const next = (year + 1).toString().slice(-2);
            semesters.push(`CH${year}${next}01`);
            semesters.push(`CH${year}${next}07`);
            semesters.push(`CH${year}${next}05`);
        }
        const client = (0, VTOPClient_1.default)();
        async function fetchGradeDetail(grade, semId) {
            if (!grade.courseId) {
                grade.details = null;
                return grade;
            }
            try {
                const form = new url_1.URLSearchParams({
                    authorizedID,
                    semesterSubId: semId,
                    courseId: grade.courseId,
                    _csrf: csrf,
                    x: new Date().toUTCString(),
                }).toString();
                const detailRes = await client.post("/vtop/examinations/examGradeView/getGradeViewDetails", form, {
                    headers: {
                        Cookie: cookieHeader,
                        "Content-Type": "application/x-www-form-urlencoded",
                        Referer: "https://vtopcc.vit.ac.in/vtop/examinations/examGradeView/StudentGradeView",
                    },
                });
                const $$$ = cheerio.load(detailRes.data);
                const rangeTable = $$$("table.table-striped")
                    .filter((_, el) => $$$(el).text().includes("Range of Grades"))
                    .first();
                if (rangeTable.length) {
                    const row = rangeTable.find("tr").eq(2);
                    const tds = row.find("td");
                    const cells = row.find("td span");
                    if (tds.length >= 11 && cells.length >= 8) {
                        grade.mean = Number(parseFloat($$$(tds[2]).text().trim()).toFixed(4));
                        grade.sd = Number(parseFloat($$$(tds[3]).text().trim()).toFixed(4));
                        grade.range = {
                            S: $$$(cells[0]).text().trim(),
                            A: $$$(cells[2]).text().trim(),
                            B: $$$(cells[3]).text().trim(),
                            C: $$$(cells[4]).text().trim(),
                            D: $$$(cells[5]).text().trim(),
                            E: $$$(cells[6]).text().trim(),
                            F: $$$(cells[7]).text().trim(),
                        };
                    }
                }
                const detailTable = $$$("table.table-striped")
                    .filter((_, el) => $$$(el).text().includes("Mark Title"))
                    .first();
                const breakdown = [];
                detailTable.find("tr").slice(2, -1).each((_, row) => {
                    const tds = $$$(row).find("td, output");
                    if (tds.length < 7)
                        return;
                    const clean = (i) => $$$(tds[i]).text().replace(/\s+/g, " ").trim();
                    breakdown.push({
                        slNo: clean(0),
                        component: clean(2),
                        maxMark: clean(4),
                        weightagePercent: clean(6),
                        status: clean(8),
                        scoredMark: clean(10),
                        weightageMark: clean(12),
                    });
                });
                grade.details = breakdown.length ? breakdown : null;
            }
            catch {
                grade.details = null;
            }
            return grade;
        }
        async function fetchSemester(semId) {
            try {
                const form = new url_1.URLSearchParams({
                    authorizedID,
                    semesterSubId: semId,
                    _csrf: csrf,
                    x: Date.now().toString(),
                }).toString();
                const resGrades = await client.post("/vtop/examinations/examGradeView/doStudentGradeView", form, {
                    headers: {
                        Cookie: cookieHeader,
                        "Content-Type": "application/x-www-form-urlencoded",
                        Referer: "https://vtopcc.vit.ac.in/vtop/examinations/examGradeView/StudentGradeView",
                    },
                });
                const $$ = cheerio.load(resGrades.data);
                const rows = $$("table.table-bordered tr").slice(2);
                if (rows.length === 0)
                    return null;
                let gpa = null;
                const grades = [];
                rows.each((_, row) => {
                    const cols = $$(row).find("td");
                    if ($$(row).attr("align") === "center") {
                        const txt = $$(row).text().trim();
                        const match = txt.match(/GPA\s*:\s*([\d.]+)/i);
                        if (match)
                            gpa = match[1];
                        return;
                    }
                    if (cols.length < 11)
                        return;
                    const btn = cols
                        .eq(11)
                        .find('button[onclick^="javascript:getGradeViewDetails"]');
                    const onclick = btn.attr("onclick");
                    const courseId = onclick?.match(/getGradeViewDetails\('([^']+)'\)/)?.[1] || null;
                    const style = $$(row).attr("style") ?? "";
                    const excludedFromCgpa = /background-color\s*:\s*#c0d8c0\b/i.test(style);
                    grades.push({
                        slNo: cols.eq(0).text().trim(),
                        courseCode: cols.eq(1).text().trim(),
                        courseTitle: cols.eq(2).text().trim(),
                        courseType: cols.eq(3).text().trim(),
                        credits: cols.eq(7).text().trim(),
                        grandTotal: cols.eq(9).text().trim(),
                        grade: cols.eq(10).text().trim(),
                        courseId,
                        graded: !excludedFromCgpa,
                    });
                });
                const detailed = await Promise.all(grades.map((g) => fetchGradeDetail(g, semId)));
                return { gpa, grades: detailed };
            }
            catch (err) {
                console.warn(`Error fetching semester ${semId}:`, err);
                return null;
            }
        }
        const resultsArray = await Promise.all(semesters.map(fetchSemester));
        const output = {};
        semesters.forEach((semId, i) => {
            const res = resultsArray[i] ?? null;
            if (res)
                output[semId] = res;
        });
        return res.status(200).json({ grades: output });
    }
    catch (err) {
        console.error(err);
        return res.status(500).json({ error: err.message });
    }
});
exports.default = router;
//# sourceMappingURL=allGrades.js.map