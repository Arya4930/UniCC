import { useState, useEffect } from "react";
import CourseCard from "./courseCard";
import { analyzeAllCalendars } from "@/lib/analyzeCalendar";
import PopupCard from "./PopupCard";
import config from '../../../../config.json';
import NoContentFound from "../NoContentFound";
import OverallAttendancePredictor from "./overallAttendancePredictor";
import { Button } from "@/components/ui/button";
import { X, BadgeQuestionMark, Calendar, FingerprintIcon } from "lucide-react";
import TimetableGrid from "./TimetableGrid";
import type { attendanceItem, BioMetricItem } from "../../../types/data/attendance";
import type { CalendarResult } from "@/types/data/semTT";
import { getBiometricSlots, getBiometricSubject, parseSlotTime } from "./biometricSubject";

export default function AttendanceTabs({ data, activeDay, setActiveDay, calendars, decimalValues }) {
  const days = ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"];
  const [expandedIdx, setExpandedIdx] = useState(null);
  const [showPredictor, setShowPredictor] = useState(false);
  const [showTimetable, setShowTimetable] = useState(false);
  const [showBiometric, setShowBiometric] = useState(false);
  const slotMap = config.slotMap;

  const dayCardsMap = {};
  days.forEach((day) => (dayCardsMap[day] = []));

  data.attendance.forEach((a) => {
    const slots = a.slotName.split("+");
    slots.forEach((slotName) => {
      const cleanSlot = slotName.trim();
      for (const day of days) {
        if (slotMap[day] && slotMap[day][cleanSlot]) {
          const info = slotMap[day][cleanSlot];
          const pct = parseInt(a.attendancePercentage);
          const cleanCourseCode = a.courseCode;
          const cls = pct < 50 ? "low" : pct < 75 ? "medium" : "high";
          dayCardsMap[day].push({
            ...a,
            courseCode: cleanCourseCode,
            slotName: cleanSlot,
            time: info.time,
            cls,
          });
        }
      }
    });
  });

  function getTimeRange(time) {
    const [start, end] = time.split("-").map((t) => t.trim());
    return {
      start: parseSlotTime(start),
      end: parseSlotTime(end),
    };
  }

  for (const day of days) {
    if (!dayCardsMap[day]) dayCardsMap[day] = [];

    dayCardsMap[day].sort((a, b) => {
      const timeA = getTimeRange(a.time);
      const timeB = getTimeRange(b.time);
      if (timeA.start !== timeB.start) return timeA.start - timeB.start;
      return a.slotName.localeCompare(b.slotName, undefined, { numeric: true });
    });

    const merged = [];
    for (let i = 0; i < dayCardsMap[day].length; i++) {
      const current = dayCardsMap[day][i];
      const next = dayCardsMap[day][i + 1];

      if (
        next &&
        current.courseTitle === next.courseTitle &&
        current.courseType === next.courseType &&
        current.faculty === next.faculty &&
        current.cls === next.cls
      ) {
        const currentRange = getTimeRange(current.time);
        const nextRange = getTimeRange(next.time);
        const gapInMinutes = nextRange.start - currentRange.end;

        if (gapInMinutes >= 0 && gapInMinutes <= 5) {
          const mergedSlotName = `${current.slotName}+${next.slotName}`;
          const mergedSlotTime = `${current.time.split("-")[0]}-${next.time.split("-")[1]}`;
          merged.push({
            ...current,
            slotName: mergedSlotName,
            time: mergedSlotTime,
          });
          i++;
        } else {
          merged.push(current);
        }
      } else {
        merged.push(current);
      }
    }

    merged.sort((a, b) => {
      const startA = parseSlotTime(a.time.split("-")[0]);
      const startB = parseSlotTime(b.time.split("-")[0]);
      return startA - startB;
    });

    dayCardsMap[day] = merged.length > 0 ? merged : [];
  }

  const daysWithClasses = days.filter((d) => dayCardsMap[d].length > 0);
  const { results, importantEvents } = analyzeAllCalendars(calendars);

  const today = new Date();
  const todayDate = today.getDate();
  const todayMonth =
    today.toLocaleString("default", { month: "long" }).toUpperCase() +
    " " +
    today.getFullYear();

  const monthData = results.find(
    (m) => m.month === todayMonth && m.year === today.getFullYear()
  );

  let isHoliday = false;
  if (monthData) {
    const todayInfo = monthData.days.find((d) => d.date === todayDate);
    if (todayInfo && todayInfo.type === "holiday") {
      isHoliday = true;
    }
  }

  useEffect(() => {
    if (!daysWithClasses.includes(activeDay)) {
      setActiveDay(daysWithClasses[0] || null);
    }
  }, [daysWithClasses]);

  const findEventDate = (searchQuery) => {
    const ev = [...importantEvents.values()].find((e) => {
      if (searchQuery instanceof RegExp) {
        return searchQuery.test(e.event);
      }
      return e.event.toLowerCase().includes(searchQuery.toLowerCase());
    });

    return ev ? ev.formattedDate : null;
  };

  const impDates = {
    cat1Date: findEventDate(/cat[\s\-]*(1|I)\b/i),
    cat2Date: findEventDate(/cat[\s\-]*(2|II)\b/i),
    lidLabDate: findEventDate(/lid.*lab/i),
    lidTheoryDate: findEventDate(/lid.*theory/i),
    midsemStart: findEventDate(/mid\s*term|midsem/i),
  };

  if (daysWithClasses.length === 0) return <NoContentFound />;

  return (
    <div className="grid gap-4">
      <h1 className="text-xl font-bold mb-4 text-center text-gray-900 dark:text-gray-100 midnight:text-gray-100">
        <button onClick={() => setShowTimetable(true)} className="mt-2 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-medium transition-colors">
          <Calendar className={`w-4 h-4`} />
        </button>
        {" "} Weekly Attendance {" "}
        <button onClick={() => setShowPredictor(true)} className="mt-2 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-medium transition-colors">
          <BadgeQuestionMark className={`w-4 h-4`} />
        </button>
      </h1>

      <div className="flex gap-2 mb-3 justify-center flex-wrap">
        {daysWithClasses.map((d) => (
          <button
            key={d}
            onClick={() => setActiveDay(d)}
            className={`px-4 py-2 rounded-md text-sm md:text-base font-medium transition-colors duration-150
              ${activeDay === d
                ? "bg-blue-600 text-white midnight:bg-blue-700"
                : "bg-gray-200 text-gray-700 hover:bg-blue-300 dark:bg-gray-700 dark:text-gray-200 dark:hover:bg-gray-600 midnight:bg-black midnight:text-gray-200 midnight:hover:bg-gray-800 midnight:outline midnight:outline-1 midnight:outline-gray-800"
              }`}
          >
            {d}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 p-2">
        {dayCardsMap[activeDay]?.map((a, idx) => (
          <div key={idx}>
            <CourseCard
              a={a}
              onClick={() => setExpandedIdx(idx)}
              activeDay={activeDay}
              isHoliday={isHoliday}
              decimalValues={decimalValues}
            />
            {expandedIdx === idx && (
              <PopupCard
                a={a}
                setExpandedIdx={setExpandedIdx}
                dayCardsMap={dayCardsMap}
                analyzeCalendars={results}
                impDates={impDates}
                decimalValues={decimalValues}
              />
            )}
          </div>
        ))}
      </div>
      <div className="flex justify-center mb-4">
        <button
          onClick={() => setShowBiometric(true)}
          className="w-80 inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium transition-colors"
        >
          <FingerprintIcon className="w-4 h-4 shrink-0" />
          <span>Show Biometric Data</span>
        </button>
      </div>

      {showPredictor && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex justify-center items-center">
          <div className="relative w-[95%] max-w-4xl max-h-[95vh] overflow-y-auto bg-gray-100 dark:bg-slate-800 midnight:bg-black rounded-2xl shadow-2xl p-5">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setShowPredictor(false)}
              className="absolute top-3 right-3 hover:bg-gray-200 dark:hover:bg-slate-700 midnight:hover:bg-gray-900"
            >
              <X size={22} className="text-gray-700 dark:text-gray-200 midnight:text-gray-200" />
            </Button>

            <OverallAttendancePredictor
              attendanceData={data.attendance}
              analyzeCalendars={results}
              dayCardsMap={dayCardsMap}
              impDates={impDates}
            />
          </div>
        </div>
      )}
      {showTimetable && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex justify-center items-center">
          <div className="relative w-[95%] max-h-[95vh] overflow-y-auto bg-gray-100 dark:bg-slate-800 midnight:bg-black rounded-2xl shadow-2xl p-5">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setShowTimetable(false)}
              className="absolute top-3 right-3 hover:bg-gray-200 dark:hover:bg-slate-700 midnight:hover:bg-gray-900"
            >
              <X size={22} className="text-gray-700 dark:text-gray-200 midnight:text-gray-200" />
            </Button>

            <TimetableGrid attendance={data.attendance} />
          </div>
        </div>
      )}
      {showBiometric && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex justify-center items-center">
          <div className="relative w-[95%] max-h-[95vh] overflow-y-auto bg-gray-100 dark:bg-slate-800 midnight:bg-black rounded-2xl shadow-2xl p-5">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setShowBiometric(false)}
              className="absolute top-3 right-3 hover:bg-gray-200 dark:hover:bg-slate-700 midnight:hover:bg-gray-900"
            >
              <X size={22} className="text-gray-700 dark:text-gray-200 midnight:text-gray-200" />
            </Button>

            <BiometricData biometricData={data.BioMetricData} courses={data.attendance} calendars={results} />
          </div>
        </div>
      )}
    </div>
  );
}

function BiometricData({ biometricData, courses, calendars }: {
  biometricData?: BioMetricItem[];
  courses: attendanceItem[];
  calendars: CalendarResult[];
}) {
  useEffect(() => {
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = "";
    };
  }, []);

  if (!biometricData || biometricData.length === 0) {
    return (
      <div className="text-center text-gray-700 dark:text-gray-200 midnight:text-gray-200">
        No biometric data available.
      </div>
    );
  }

  const getStatusColor = (status: string) => {
    switch (status) {
      case "Posted":
        return "text-green-600 dark:text-green-400 midnight:text-green-400";

      case "Student Multiple Punch":
        return "text-yellow-600 dark:text-yellow-400 midnight:text-yellow-400";

      case "Student Punched Before Faculty Punched":
        return "text-red-600 dark:text-red-400 midnight:text-red-400";

      case "Punched outside Attendance Hours":
        return "text-red-600 dark:text-red-400 midnight:text-red-400";

      default:
        return "text-gray-600 dark:text-gray-400 midnight:text-gray-400";
    }
  };

  return (
    <div className="mt-3 w-full space-y-5">
      <h2 className="text-lg font-semibold text-gray-800 dark:text-gray-100 midnight:text-gray-100 mb-2">
        Biometric Attendance ( Last 7 Days )
      </h2>

      {biometricData.map((day, idx) => {
        const slots = getBiometricSlots(day.date, calendars);
        return (
          <div key={idx} className="overflow-x-auto">
            <div className="py-2 font-semibold text-gray-800 bg-gray-200 dark:bg-gray-800 dark:text-gray-100 midnight:bg-black midnight:text-gray-100">
              {day.date}
            </div>

            {day.biometric.length === 0 ? (
              <div className="p-4 text-center text-sm text-gray-500 dark:text-gray-400 midnight:text-gray-400">
                No punches recorded.
              </div>
            ) : (
              <table data-scrollable className="table-fixed border-collapse w-full text-center text-sm">
                <colgroup>
                  <col className="w-[44%]" />
                  <col className="w-[32%]" />
                  <col className="w-[24%]" />
                </colgroup>
                <tbody>
                  {day.biometric.map((punch, i) => {
                    const subject = getBiometricSubject(punch, courses, slots);
                    return (
                      <tr
                        key={i}
                        className="text-gray-800 dark:text-gray-200 midnight:text-gray-200"
                      >
                        <td className="border border-gray-300 dark:border-gray-700 midnight:border-gray-800 px-2 py-2 text-left break-words sm:px-3">
                          {subject && <div className="font-medium">{subject}</div>}
                          <div className={subject ? "mt-0.5 text-xs text-gray-600 dark:text-gray-400 midnight:text-gray-400" : "font-medium"}>
                            {punch.venue}
                          </div>
                        </td>

                        <td className="border border-gray-300 dark:border-gray-700 midnight:border-gray-800 px-1.5 py-2 break-words sm:px-3">
                          {punch.time}
                        </td>

                        <td className="border border-gray-300 dark:border-gray-700 midnight:border-gray-800 px-1.5 py-2 break-words sm:px-3">
                          <span className={`${getStatusColor(punch.status)} ${punch.status.length > 16 ? "text-xs sm:text-sm" : ""}`}>
                            {punch.status}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
            )}
          </div>
        );
      })}
    </div>
  );
}
