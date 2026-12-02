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
const fetchTimeTable_1 = __importDefault(require("./fetchTimeTable"));
const marks_1 = require("./marks");
const addClassData_1 = require("../lib/addClassData");
const router = express_1.default.Router();
/**
 * @openapi
 * /api/attendance:
 *   post:
 *     tags:
 *       - Academics
 *     summary: Fetch merged attendance, timetable, and marks for a semester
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
 *               - semesterId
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
 *               semesterId:
 *                 type: string
 *                 example: CH20242501
 *     responses:
 *       200:
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 attRes:
 *                   type: object
 *                   properties:
 *                     semester:
 *                       type: string
 *                     attendance:
 *                       type: array
 *                       items:
 *                         type: object
 *                         properties:
 *                           courseCode:
 *                             type: string
 *                           courseTitle:
 *                             type: string
 *                           slotName:
 *                             type: string
 *                           faculty:
 *                             type: string
 *                             nullable: true
 *                           attendedClasses:
 *                             type: number
 *                             nullable: true
 *                           totalClasses:
 *                             type: number
 *                             nullable: true
 *                           attendancePercentage:
 *                             type: string
 *                             nullable: true
 *                           credits:
 *                             type: string
 *                             nullable: true
 *                           slotVenue:
 *                             type: string
 *                             nullable: true
 *                           category:
 *                             type: string
 *                             nullable: true
 *                           viewLink:
 *                             oneOf:
 *                               - type: string
 *                               - type: array
 *                                 items:
 *                                   type: object
 *                                   properties:
 *                                     date:
 *                                       type: string
 *                                     status:
 *                                       type: string
 *                 marksRes:
 *                   type: object
 *       500:
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 error:
 *                   type: string
 */
function mergeAttendanceWithTimetable(attendance, timetable) {
    const merged = [];
    timetable.forEach(tt => {
        const ttCourseCode = tt.courseCode.trim();
        const attEntry = attendance.find(att => (att?.courseCode?.split(" ")[0] ?? "").trim() === ttCourseCode);
        const cleanedVenue = tt.slotVenue
            ? (() => {
                const cleaned = tt.slotVenue.replace(/\s+/g, " ").trim();
                const matches = cleaned.match(/[A-Z]+\d*\s*-\s*\d+\s*[A-Z]?/g);
                return matches ? matches[matches.length - 1] : null;
            })()
            : null;
        if (attEntry) {
            merged.push({
                ...attEntry,
                classId: tt.classId,
                credits: tt.LTPJC?.split(" ")[4] || null,
                slotVenue: cleanedVenue,
                category: tt.category || null,
            });
        }
        else {
            merged.push({
                slNo: null,
                courseCode: tt.courseCode,
                courseTitle: tt.course,
                courseType: null,
                slotName: "NILL",
                faculty: tt.facultyDetails || null,
                attendedClasses: null,
                totalClasses: null,
                attendancePercentage: null,
                viewLink: null,
                classId: tt.classId,
                credits: tt.LTPJC?.split(" ")[4] || null,
                slotVenue: cleanedVenue,
                category: tt.category || null,
            });
        }
    });
    return merged;
}
router.post("/", async (req, res) => {
    try {
        const { cookies, authorizedID, csrf, semesterId } = req.body;
        const cookieHeader = Array.isArray(cookies) ? cookies.join("; ") : cookies;
        if (!csrf || !authorizedID)
            throw new Error("Cannot find _csrf or authorizedID");
        const client = (0, VTOPClient_1.default)();
        const ttRes = await client.post("/vtop/processViewStudentAttendance", new url_1.URLSearchParams({
            authorizedID: String(authorizedID),
            semesterSubId: semesterId ?? "",
            _csrf: String(csrf),
            x: Date.now().toString(),
        }).toString(), {
            headers: {
                Cookie: cookieHeader,
                "Content-Type": "application/x-www-form-urlencoded",
                Referer: "https://vtopcc.vit.ac.in/vtop/open/page",
            },
            maxRedirects: 0,
            validateStatus: (s) => s < 400 || s === 302,
        });
        const courseInfo = await (0, fetchTimeTable_1.default)(cookieHeader, authorizedID, csrf, semesterId);
        const courseCreditMap = {};
        courseInfo.forEach(course => {
            courseCreditMap[course.courseCode.trim()] = parseFloat(course.LTPJC?.split(" ")[4] || "0");
        });
        const marksRes = await (0, marks_1.getMarks)(cookieHeader, authorizedID, csrf, semesterId, client, courseCreditMap);
        const $$$ = cheerio.load(ttRes.data);
        const attendance = [];
        $$$("#getStudentDetails table#AttendanceDetailDataTable tbody tr").each((i, row) => {
            const cols = $$$(row).find("td");
            if (cols.length < 8)
                return;
            const courseDetail = cols.eq(2).text().replace(/\s+/g, " ").trim();
            const classDetail = cols.eq(3).text().replace(/\s+/g, " ").trim();
            const courseMatch = courseDetail.match(/^([A-Z0-9]+)\s*-\s*(.+)$/);
            const courseType = courseDetail.match(/-\s*(Theory Only|Lab Only|Soft Skill|Embedded Lab|Embedded Theory)$/)?.[1] || null;
            const isLab = courseType === "Lab Only" || courseType === "Embedded Lab";
            const attendancePercent = cols.eq(7).text().replace("%", "").trim();
            attendance.push({
                slNo: cols.eq(0).text().trim(),
                courseCode: courseMatch
                    ? `${courseMatch[1]}${isLab ? "(L)" : "(T)"}`
                    : courseDetail,
                courseTitle: courseMatch?.[2]
                    ?.replace(/\s*-\s*(Theory Only|Lab Only|Soft Skill|Embedded Lab|Embedded Theory)$/, "")
                    .trim() || courseDetail,
                courseType,
                slotName: classDetail.match(/^[^-]+\s*-\s*(.*?)\s*-\s*.+$/)?.[1] || "NILL",
                faculty: cols.eq(4).text().replace(/\s+/g, " ").trim(),
                attendedClasses: parseInt(cols.eq(5).text().trim()) || 0,
                totalClasses: parseInt(cols.eq(6).text().trim()) || 0,
                attendancePercentage: Number.isFinite(Number(attendancePercent)) ? attendancePercent : "0",
                viewLink: cols.eq(9).find("a").attr("onclick") || null,
            });
        });
        const mergedAttendance = mergeAttendanceWithTimetable(attendance, courseInfo);
        async function fetchDetail(course) {
            if (!course.viewLink || typeof course.viewLink !== "string")
                return course;
            const match = course.viewLink.match(/callStudentAttendanceDetailDisplay\('([^']+)','([^']+)','([^']+)','([^']+)'\)/);
            if (!match)
                return course;
            const [, semesterSubId, studentId, classId, slotName] = match;
            try {
                const attendanceRes = await client.post("/vtop/processViewAttendanceDetail", new url_1.URLSearchParams({
                    _csrf: String(csrf),
                    semesterSubId: String(semesterSubId),
                    registrationNumber: String(studentId),
                    authorizedID: String(authorizedID),
                    x: Date.now().toString(),
                    courseId: String(classId),
                    courseType: String(slotName),
                }).toString(), {
                    headers: {
                        Cookie: cookieHeader,
                        "Content-Type": "application/x-www-form-urlencoded",
                    },
                    maxRedirects: 0,
                    validateStatus: (s) => s < 400 || s === 302,
                });
                const $$$ = cheerio.load(attendanceRes.data);
                const detailed = [];
                $$$("table#StudentAttendanceDetailDataTable tbody tr").each((i, row) => {
                    const cols = $$$(row).find("td");
                    if (cols.length < 5)
                        return;
                    detailed.push({
                        date: cols.eq(1).text().trim(),
                        status: cols.eq(4).text().trim(),
                    });
                });
                course.viewLink = detailed;
            }
            catch (err) {
                console.error(`Failed fetching detail for ${course.courseCode}`, err.message);
            }
            return course;
        }
        const detailedAttendance = await Promise.all(mergedAttendance.map(fetchDetail));
        const BioMetricData = [];
        for (let i = 0; i < 7; i++) {
            const date = new Date();
            date.setDate(date.getDate() - i);
            const fromDate = date.toLocaleDateString("en-GB", {
                day: "2-digit",
                month: "short",
                year: "numeric"
            }).replace(/ /g, "-");
            const bioRes = await client.post("/vtop/getStudViewBioList", new url_1.URLSearchParams({
                authorizedID: String(authorizedID),
                fromDate,
                _csrf: String(csrf),
                x: Date.now().toString(),
            }).toString(), {
                headers: {
                    Cookie: cookieHeader,
                    "Content-Type": "application/x-www-form-urlencoded",
                    Referer: "https://vtopcc.vit.ac.in/vtop/open/page",
                },
                maxRedirects: 0,
                validateStatus: (s) => s < 400 || s === 302,
            });
            const $$$bio = cheerio.load(bioRes.data);
            const biometric = [];
            $$$bio("table.table-bordered tr").each((i, el) => {
                const cells = $$$bio(el)
                    .find("td")
                    .map((_, td) => $$$bio(td).text().trim())
                    .get();
                if (cells.length !== 4 || i === 0)
                    return;
                const [_, venue, time, status] = cells;
                if (!venue || !time || !status)
                    return;
                biometric.push({
                    venue,
                    time,
                    status
                });
            });
            if (biometric.length > 0) {
                BioMetricData.push({
                    date: fromDate,
                    biometric
                });
            }
        }
        return res.status(200).json({ attRes: { semester: semesterId, attendance: detailedAttendance, BioMetricData: BioMetricData }, marksRes: marksRes });
    }
    catch (err) {
        console.error(err);
        return res.status(500).json({ error: err.message });
    }
});
router.get("/marks", async (req, res) => {
    try {
        const classId = req.query.classId;
        const stats = await (0, addClassData_1.fetchClassStatistics)(classId);
        if (!stats || stats.mean === undefined) {
            return res.status(404).json({ error: "Class statistics not found" });
        }
        return res.status(200).json(stats);
    }
    catch (err) {
        console.error(err);
        return res.status(500).json({ error: err.message });
    }
});
exports.default = router;
//# sourceMappingURL=attendance.js.map