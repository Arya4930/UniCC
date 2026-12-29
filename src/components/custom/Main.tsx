'use client';
import { useState, useEffect, useRef } from "react";
import { ReloadModal } from "./reloadModel";
import LoginForm from "./loginForm";
import DashboardContent from "./Dashboard";
import Footer from "./footer/Footer";
import config from "../../../config.json";
import { attendanceRes, ODListItem, ODListRaw } from "@/types/data/attendance";
import { AllGradesRes } from "@/types/data/allgrades";
import { loadActivityTree, saveActivityTree } from "@/lib/activit-tree";
import demoData from '../../app/demoData.json';
import { AnimatePresence, motion } from "framer-motion";
import DomainMigration from "./DomainMigration";

export const API_BASE = process.env.NODE_ENV === "production" ? process.env.NEXT_PUBLIC_API_BASE : "http://localhost:3000";

export type settings = {
  decimalValues: boolean;
  CGPAHidden: boolean;
  attendancePercentageOrString: "percentage" | "str";
  currSemesterID: string;
  calendarType: "ALL" | "ALL02" | "ALL03" | "ALL05" | "ALL06" | "ALL08" | "ALL11" | "WEI";
  loadingScreen: boolean;
  autoReload?: {
    isOn: boolean;
    times: string[];
    lastReloadTime: string | null;
  }
}

export type IDs = {
  VtopUsername: string;
  VtopPassword: string;
  MoodleUsername: string;
  MoodlePassword: string;
}

export const defaultSettings: settings = {
  decimalValues: false,
  CGPAHidden: false,
  attendancePercentageOrString: "percentage",
  currSemesterID: config.semesterIDs[config.semesterIDs.length - 2],
  calendarType: "ALL",
  loadingScreen: false,
  autoReload: {
    isOn: false,
    times: ["11:59", "18:00"],
    lastReloadTime: null,
  }
};

export const defaultIDs: IDs = {
  VtopUsername: "",
  VtopPassword: "",
  MoodleUsername: "",
  MoodlePassword: "",
}

export default function LoginPage() {
  // --- State Management ---
  const [IDs, setIDs] = useState<IDs>(defaultIDs);
  const [message, setMessage] = useState<string>("");
  const [attendanceData, setAttendanceData] = useState<attendanceRes | null>({});
  const [marksData, setMarksData] = useState<object>({});
  const [GradesData, setGradesData] = useState<object>({});
  const [AllGradesData, setAllGradesData] = useState<AllGradesRes>({});
  const [ScheduleData, setScheduleData] = useState<object>({});
  const [hostelData, sethostelData] = useState<object>({});
  const [Calender, setCalender] = useState<object>({});
  const [activeDay, setActiveDay] = useState<string>("");
  const [isReloading, setIsReloading] = useState<boolean>(false);
  const [activeTab, setActiveTab] = useState<string>("attendance");
  const [attendancePercentage, setattendancePercentage] = useState<object>({});
  const [ODhoursData, setODhoursData] = useState<object>({});
  const [ODhoursIsOpen, setODhoursIsOpen] = useState<boolean>(false);
  const [isLoggedIn, setIsLoggedIn] = useState<boolean>(false);
  const [GradesDisplayIsOpen, setGradesDisplayIsOpen] = useState<boolean>(false);
  const [activeSubTab, setActiveSubTab] = useState<string>("marks");
  const [HostelActiveSubTab, setHostelActiveSubTab] = useState<string>("mess");
  const [activeAttendanceSubTab, setActiveAttendanceSubTab] = useState<string>("attendance");
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [progressBar, setProgressBar] = useState<number>(0);
  const [moodleData, setMoodleData] = useState([]);
  const [vitolData, setVitolData] = useState([]);
  const [isAPIworking, setIsAPIworking] = useState<boolean>(false);
  const [demoMode, setDemoMode] = useState<boolean>(false);
  const [settings, setSettings] = useState<settings>(defaultSettings);
  const hasCheckedAutoReload = useRef<boolean>(false);

  useEffect(() => {
    const day = new Date().toLocaleDateString("en-US", { weekday: "short" }).toUpperCase();
    setActiveDay(day);

    const checkAPIStatus = async () => {
      try {
        const res = await fetch(`${API_BASE}/api/status`);
        const data = await res.json();
        setIsAPIworking(data.text === "API is working" ? false : true);
      } catch (err) {
        setIsAPIworking(true);
      }
    }
    checkAPIStatus();
  }, []);

  function setAttendanceAndOD(attendance: attendanceRes): void {
    setAttendanceData(attendance);
    let totalClass = 0;
    let attendedClasses = 0;
    attendance.attendance?.forEach(course => {
      totalClass += course.totalClasses || 0;
      attendedClasses += course.attendedClasses || 0;
    });
    setattendancePercentage({ "percentage": Math.round(attendedClasses * 10000 / totalClass) / 100, "str": `${attendedClasses}/${totalClass}` });

    let ODList: ODListRaw = {};
    attendance.attendance.forEach(course => {
      if (!course.viewLink || !Array.isArray(course.viewLink)) return;

      course.viewLink.forEach(day => {
        if (day.status === "On Duty") {
          if (!ODList[day.date]) {
            ODList[day.date] = [];
          }
          let hours = course.slotName.startsWith("L") ? 2 : 1;
          ODList[day.date].push({
            title: course.courseTitle,
            type: course.slotName.startsWith("L") ? "LAB" : "TH",
            hours
          });
        }
      });
    });
    const formattedList: ODListItem[] = Object.entries(ODList)
      .map(([date, courses]) => ({
        date,
        courses,
        total: courses.reduce((sum, c) => sum + c.hours, 0)
      }))
      .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
    setODhoursData(formattedList);
  }

  // --- Effects ---
  useEffect(() => {
    const storedAttendance = localStorage.getItem("attendance");
    const storedMarks = localStorage.getItem("marks");
    const storedGrades = localStorage.getItem("grades");
    const storedAllGrades = localStorage.getItem("allGrades");
    const storedUsername = localStorage.getItem("username");
    const storedPassword = localStorage.getItem("password");
    const storedMoodleUsername = localStorage.getItem("moodle_username");
    const storedMoodlePassword = localStorage.getItem("moodle_password");
    const storedSchedule = localStorage.getItem("schedule");
    const storedHoste = localStorage.getItem("hostel");
    const calendar = localStorage.getItem("calender");
    const MoodleData = localStorage.getItem("moodleData");
    const VitolData = localStorage.getItem("vitolData");
    const settings = localStorage.getItem("settings");
    const IDs = localStorage.getItem("IDs");

    const parsedStoredAttendance: attendanceRes | null = storedAttendance ? JSON.parse(storedAttendance) : null;
    if (parsedStoredAttendance && parsedStoredAttendance.attendance) {
      setAttendanceAndOD(parsedStoredAttendance);
    }
    if (storedMarks) setMarksData(JSON.parse(storedMarks));
    if (storedSchedule) setScheduleData(JSON.parse(storedSchedule));
    if (storedGrades) setGradesData(JSON.parse(storedGrades));
    if (storedAllGrades) setAllGradesData(JSON.parse(storedAllGrades));
    if (storedHoste) sethostelData(JSON.parse(storedHoste));
    if (calendar) setCalender(JSON.parse(calendar));
    if (MoodleData) setMoodleData(JSON.parse(MoodleData));
    if (VitolData) setVitolData(JSON.parse(VitolData));
    setIDs({
      VtopUsername: storedUsername || "",
      VtopPassword: storedPassword || "",
      MoodleUsername: storedMoodleUsername || "",
      MoodlePassword: storedMoodlePassword || ""
    })
    if (IDs) setIDs(JSON.parse(IDs));
    if (settings) {
      const parsedSettings = JSON.parse(settings);
      setSettings({
        ...defaultSettings,
        ...parsedSettings
      });
    }
    setIsLoggedIn((storedUsername && storedPassword) || (JSON.parse(IDs)?.VtopUsername && JSON.parse(IDs)?.VtopPassword) ? true : false);
    setTimeout(() => setIsLoading(false), 300);
  }, []);

  const loginToVTOP = async (retry = false) => {
    try {
      window.scrollTo({ top: 0, behavior: "smooth" });
      setProgressBar(10);
      setMessage("Logging in and fetching data...");
      const loginRes = await fetch(`${API_BASE}/api/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: IDs.VtopUsername,
          password: IDs.VtopPassword
        }),
      });

      const data = await loginRes.json();

      if (data.message?.includes("Invalid Captcha") && !retry) {
        console.warn("Invalid Captcha. Retrying once...");
        return await loginToVTOP(true);
      }

      if (!data.success || !data.authorizedID || !data.cookies)
        throw new Error(data.message || "Login failed.");

      setMessage((prev) => prev + "\n✅ Login successful");
      setProgressBar((prev) => prev + 30);

      return {
        cookies: data.cookies,
        authorizedID: data.authorizedID,
        csrf: data.csrf,
      };
    } catch (err: any) {
      throw err;
    }
  };

  const handleLogin = async (currSemesterID = config.semesterIDs[config.semesterIDs.length - 2]) => {
    try {
      const { cookies, authorizedID, csrf } = await loginToVTOP();
      localStorage.setItem("IDs", JSON.stringify(IDs));

      const [
        { attRes, marksRes },
        gradesRes,
        ScheduleRes,
        HostelRes,
        calenderRes,
        allGradesRes
      ] = await Promise.all([
        fetch(`${API_BASE}/api/attendance`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ cookies: cookies, authorizedID, csrf, semesterId: currSemesterID }),
        }).then(async r => {
          const j = await r.json();
          setMessage(prev => prev + "\n✅ Attendance/Marks fetched");
          setProgressBar(prev => prev + 10);
          return j;
        }),

        fetch(`${API_BASE}/api/grades`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ cookies: cookies, authorizedID, csrf, semesterId: currSemesterID }),
        }).then(async r => {
          const j = await r.json();
          setMessage(prev => prev + "\n✅ Grades fetched");
          setProgressBar(prev => prev + 5);
          return j;
        }),

        fetch(`${API_BASE}/api/schedule`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ cookies: cookies, authorizedID, csrf, semesterId: currSemesterID }),
        }).then(async r => {
          const j = await r.json();
          setMessage(prev => prev + "\n✅ Exam schedule fetched");
          setProgressBar(prev => prev + 5);
          return j;
        }),

        fetch(`${API_BASE}/api/hostel`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ cookies: cookies, authorizedID, csrf }),
        }).then(async r => {
          const j = await r.json();
          setMessage(prev => prev + "\n✅ Hostel details fetched");
          setProgressBar(prev => prev + 5);
          return j;
        }),

        fetch(`${API_BASE}/api/calendar`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            cookies: cookies,
            authorizedID, csrf,
            type: settings.calendarType || "ALL",
            semesterId: currSemesterID
          }),
        }).then(async r => {
          const j = await r.json();
          setMessage(prev => prev + "\n✅ Calendar fetched");
          setProgressBar(prev => prev + 5);
          return j;
        }),
        fetch(`${API_BASE}/api/all-grades`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ cookies: cookies, authorizedID, csrf }),
        }).then(async r => {
          const j = await r.json();
          setMessage(prev => prev + "\n✅ All grades fetched");
          setProgressBar(prev => prev + 10);
          return j;
        }),
      ]);

      setMessage(prev => prev + "\nFinalizing and saving data...");

      setAttendanceAndOD(attRes);
      setMarksData(marksRes);
      setGradesData(gradesRes);
      setAllGradesData(allGradesRes);
      setScheduleData(ScheduleRes);
      sethostelData(HostelRes);
      setCalender(calenderRes);

      localStorage.setItem("attendance", JSON.stringify(attRes));
      localStorage.setItem("marks", JSON.stringify(marksRes));
      localStorage.setItem("grades", JSON.stringify(gradesRes));
      localStorage.setItem("allGrades", JSON.stringify(allGradesRes));
      localStorage.setItem("schedule", JSON.stringify(ScheduleRes));
      localStorage.setItem("hostel", JSON.stringify(HostelRes));
      localStorage.setItem("calender", JSON.stringify(calenderRes));

      setMessage(prev => prev + "\n✅ All data loaded successfully!");
      setProgressBar(100);
      setIsLoggedIn(true);
      setIsReloading(false);

      const tree = loadActivityTree();
      tree.increment();
      saveActivityTree(tree);

      return true;
    } catch (err) {
      console.error(err);
      setMessage(
        "❌ " + (err instanceof Error ? err.message : "Login failed")
      );
      setProgressBar(0);
      throw err;
    }
  };

  // --- Event Handlers ---
  const handleReloadRequest = async () => {
    setIsReloading(true);
    setProgressBar(10);
    setMessage("Reloading data...");
    localStorage.setItem("IDs", JSON.stringify(IDs));

    try {
      const { cookies, authorizedID, csrf } = await loginToVTOP();

      const coreTask = fetch(`${API_BASE}/api/attendance`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          cookies,
          authorizedID,
          csrf,
          semesterId: settings.currSemesterID || config.semesterIDs[config.semesterIDs.length - 2],
        }),
      }).then(async r => {
        const { attRes, marksRes } = await r.json();
        setAttendanceAndOD(attRes);
        setMarksData(marksRes);
        localStorage.setItem("attendance", JSON.stringify(attRes));
        localStorage.setItem("marks", JSON.stringify(marksRes));
        setMessage(prev => prev + "\n✅ Attendance & Marks fetched");
        setProgressBar(prev => prev + 30);
      });

      const tasks: Promise<void>[] = [coreTask];
      const moodleUsername = IDs.MoodleUsername;
      const moodlePassword = IDs.MoodlePassword;

      if (moodleUsername && moodlePassword) {
        tasks.push(
          (async () => {
            try {
              const res = await fetch(`${API_BASE}/api/lms-data`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  username: moodleUsername,
                  pass: moodlePassword,
                }),
              });

              if (!res.ok) throw new Error(`HTTP ${res.status}`);

              const moodleData = await res.json();

              if (!Array.isArray(moodleData)) {
                throw new Error("Invalid Moodle response");
              }

              const prevData = JSON.parse(
                localStorage.getItem("moodleData") || "[]"
              );

              const merged = moodleData.map(item => {
                const prevItem = prevData.find(p => p.url === item.url);
                return {
                  ...item,
                  hidden: prevItem?.hidden ?? false,
                };
              });

              setMoodleData(merged);
              localStorage.setItem("moodleData", JSON.stringify(merged));
              setMessage(prev => prev + "\n✅ Moodle data fetched");
              setProgressBar(prev => prev + 20);

            } catch (error) {
              console.error("Moodle fetch failed:", error);
              setMessage(prev => prev + "\n⚠️ Moodle data unavailable; keeping previous data.");

              const prevData = JSON.parse(
                localStorage.getItem("moodleData") || "[]"
              );
              setMoodleData(Array.isArray(prevData) ? prevData : []);
            }
          })()
        );
      }

      // tasks.push(
      //   (async () => {
      //     const res = await fetch(`${API_BASE}/api/grades`, {
      //       method: "POST",
      //       headers: { "Content-Type": "application/json" },
      //       body: JSON.stringify({ cookies, authorizedID, csrf, semesterId: settings.currSemesterID }),
      //     });
      //     const GradesData = await res.json();
      //     setGradesData(GradesData);
      //     localStorage.setItem("grades", JSON.stringify(GradesData));
      //     setMessage(prev => prev + "\n✅ Grades data fetched");
      //     setProgressBar(prev => prev + 20);
      //   })()
      // )

      // tasks.push(
      //   (async () => {
      //     const res = await fetch(`${API_BASE}/api/schedule`, {
      //       method: "POST",
      //       headers: { "Content-Type": "application/json" },
      //       body: JSON.stringify({ cookies: cookies, authorizedID, csrf, semesterId: settings.currSemesterID || config.semesterIDs[config.semesterIDs.length - 2] }),
      //     })
      //     const scheduleData = await res.json();
      //     setScheduleData(scheduleData);
      //     localStorage.setItem("schedule", JSON.stringify(scheduleData));
      //     setMessage(prev => prev + "\n✅ Schedule data fetched");
      //     setProgressBar(prev => prev + 20);
      //   })()
      // )
      await Promise.all(tasks);

      const nowISO = new Date().toISOString();
      setSettings(prev => {
        const updated: settings = {
          ...prev,
          autoReload: {
            isOn: prev.autoReload?.isOn ?? false,
            times: prev.autoReload?.times ?? ["11:59", "18:00"],
            lastReloadTime: nowISO,
          },
        };
        localStorage.setItem("settings", JSON.stringify(updated));
        return updated;
      });

      setProgressBar(100);
      setIsLoggedIn(true);
      setIsReloading(false);

    } catch (err) {
      console.error(err);
      setMessage(
        "❌ " + (err instanceof Error ? err.message : "Login failed")
      );
      setProgressBar(0);
    }
  };

  const handleLogOutRequest = () => {
    setIsLoggedIn(false);
    setIDs(defaultIDs);

    const keysToKeep = ["theme", "activityTree", "settings"];

    const saved: Record<string, string | null> = {};
    keysToKeep.forEach((key) => {
      saved[key] = localStorage.getItem(key);
    });

    localStorage.clear();

    keysToKeep.forEach((key) => {
      if (saved[key] !== null) {
        localStorage.setItem(key, saved[key]!);
      }
    });

    setAttendanceData({});
    setMarksData({});
    setGradesData({});
    setScheduleData({});
    setMessage("");
  };

  const handleFormSubmit = (e) => {
    e.preventDefault();
    if (!IDs.VtopUsername || !IDs.VtopPassword) {
      return alert("Please fill all the fields!");
    }
    handleLogin();
  };

  const [isOffline, setIsOffline] = useState(false);

  useEffect(() => {
    setIsOffline(!navigator.onLine);
    const goOffline = () => setIsOffline(true);
    const goOnline = () => setIsOffline(false);

    window.addEventListener("offline", goOffline);
    window.addEventListener("online", goOnline);

    return () => {
      window.removeEventListener("offline", goOffline);
      window.removeEventListener("online", goOnline);
    };
  }, []);

  // --- Auto-Reload Check on App Open ---
  useEffect(() => {
    if (isLoading || hasCheckedAutoReload.current || isReloading || !isLoggedIn || demoMode) {
      return;
    }

    if (isOffline || (typeof navigator !== "undefined" && !navigator.onLine)) {
      return;
    }

    if (!IDs.VtopUsername || !IDs.VtopPassword) {
      return;
    }

    const autoReload = settings.autoReload;
    if (!autoReload?.isOn || !Array.isArray(autoReload.times) || autoReload.times.length === 0) {
      return;
    }

    const now = new Date();
    let mostRecentScheduledTime: number | null = null;

    for (const timeStr of autoReload.times) {
      const [hours, minutes] = timeStr.split(":").map(Number);
      if (isNaN(hours) || isNaN(minutes)) continue;

      const scheduled = new Date(now);
      scheduled.setHours(hours, minutes, 0, 0);

      if (now.getTime() < scheduled.getTime()) {
        scheduled.setDate(scheduled.getDate() - 1);
      }

      const scheduledMs = scheduled.getTime();
      if (mostRecentScheduledTime === null || scheduledMs > mostRecentScheduledTime) {
        mostRecentScheduledTime = scheduledMs;
      }
    }

    if (mostRecentScheduledTime !== null) {
      const lastReload = autoReload.lastReloadTime
        ? new Date(autoReload.lastReloadTime).getTime()
        : 0;

      if (!lastReload || isNaN(lastReload) || lastReload < mostRecentScheduledTime) {
        hasCheckedAutoReload.current = true;
        handleReloadRequest();
      } else {
        hasCheckedAutoReload.current = true;
      }
    }
  }, [isLoading, isLoggedIn, IDs, settings, isReloading, isOffline, demoMode]);

  const handleDemoClick = () => {
    setDemoMode(true);
    setIDs({
      VtopUsername: demoData.username,
      VtopPassword: demoData.password,
      MoodleUsername: "",
      MoodlePassword: ""
    });

    setSettings(defaultSettings);
    setAttendanceData(demoData.attendance);
    setMarksData(demoData.marks);
    setGradesData(demoData.grades);
    setAllGradesData(demoData.allGrades);
    setScheduleData(demoData.schedule);
    sethostelData(demoData.hostel);
    setCalender(demoData.calender);
    setIsLoggedIn(true);
  }

  const [showReloadBanner, setShowReloadBanner] = useState(false);

  useEffect(() => {
    let timer;

    if (isReloading) {
      setShowReloadBanner(true);
    } else {
      timer = setTimeout(() => {
        setShowReloadBanner(false);
      }, 500);
    }

    return () => clearTimeout(timer);
  }, [isReloading]);

  const [isOldDomain, setIsOldDomain] = useState(false);

  useEffect(() => {
    setIsOldDomain(window.location.hostname === "uni-cc.site");
  }, []);

  if (isOldDomain) {
    return <DomainMigration />;
  }

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 dark:bg-gray-900 midnight:bg-black">
        <div className="flex flex-col items-center space-y-4">
          <div className="animate-spin rounded-full h-12 w-12 border-4 border-t-transparent border-gray-500"></div>
          <p className="text-gray-600 dark:text-gray-300">Loading app...</p>
        </div>
      </div>
    );
  }

  return (
    <motion.div
      className="min-h-screen bg-gray-50 dark:bg-gray-900 midnight:bg-black flex flex-col text-gray-900 dark:text-gray-100 midnight:text-gray-100 transition-colors"
    >
      {isAPIworking && !isOffline && (
        <div className="top-0 left-0 w-full bg-yellow-500 text-black text-center py-2 font-medium">
          ⚠️ Unable to connect to API services. Please check back later. ⚠️
        </div>
      )}
      <motion.div layout>
        <AnimatePresence>
          {showReloadBanner && (
            settings.loadingScreen ? (
              <ReloadModal
                message={message}
                onClose={() => setIsReloading(false)}
                progressBar={progressBar}
              />
            ) : (
              <motion.div
                layout
                initial={{ opacity: 0, y: -40 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -40 }}
                transition={{ duration: 0.35, ease: "easeOut" }}
                className="w-full z-50 bg-blue-500 text-white shadow-lg"
              >
                <div className="flex flex-col items-center justify-center py-2 px-4 text-sm font-medium">
                  <span className="whitespace-pre-wrap">{message}</span>

                  {progressBar !== undefined && (
                    <div className="w-full max-w-xl mt-2 h-2 bg-blue-300/40 rounded overflow-hidden">
                      <motion.div
                        initial={{ width: 0 }}
                        animate={{ width: `${progressBar}%` }}
                        transition={{ duration: 0.3 }}
                        className="h-full bg-blue-100"
                      />
                    </div>
                  )}
                </div>
              </motion.div>
            )
          )}
        </AnimatePresence>
      </motion.div>

      {(!isLoggedIn && !demoMode) && (
        <div className="flex-grow flex items-center justify-center p-4">
          <LoginForm
            username={IDs.VtopUsername}
            setUsername={(val: string) =>
              setIDs(prev => ({ ...prev, VtopUsername: val }))
            }
            password={IDs.VtopPassword}
            setPassword={(val: string) =>
              setIDs(prev => ({ ...prev, VtopPassword: val }))
            }
            message={message}
            handleFormSubmit={handleFormSubmit}
            progressBar={progressBar}
            handleDemoClick={handleDemoClick}
          />
        </div>
      )}

      {(isLoggedIn || demoMode) && (
        <>
          {/* <div className="top-0 left-0 w-full bg-yellow-500 text-black text-center py-2 font-medium">
        After the recent VTOP update our API seems to be not working properly. We are working on fixing it. Please check back later. ⚠️
      </div> */}
          {isOffline && <div className="top-0 left-0 w-full bg-yellow-500 text-black text-center py-2 font-medium">
            ⚠️ You’re currently offline. Some features may not work.
          </div>}
          {demoMode && <div className="top-0 left-0 w-full bg-blue-500 text-white text-center py-2 font-medium">
            ℹ️ You are in Demo Mode. Data shown is for demonstration purposes only.
          </div>}
          <DashboardContent
            activeTab={activeTab}
            setActiveTab={setActiveTab}
            handleLogOutRequest={handleLogOutRequest}
            handleReloadRequest={handleReloadRequest}
            GradesData={GradesData}
            allGradesData={AllGradesData}
            attendancePercentage={attendancePercentage}
            ODhoursData={ODhoursData}
            ODhoursIsOpen={ODhoursIsOpen}
            setODhoursIsOpen={setODhoursIsOpen}
            GradesDisplayIsOpen={GradesDisplayIsOpen}
            setGradesDisplayIsOpen={setGradesDisplayIsOpen}
            attendanceData={attendanceData}
            activeDay={activeDay}
            setActiveDay={setActiveDay}
            marksData={marksData}
            activeSubTab={activeSubTab}
            setActiveSubTab={setActiveSubTab}
            ScheduleData={ScheduleData}
            hostelData={hostelData}
            HostelActiveSubTab={HostelActiveSubTab}
            setHostelActiveSubTab={setHostelActiveSubTab}
            activeAttendanceSubTab={activeAttendanceSubTab}
            setActiveAttendanceSubTab={setActiveAttendanceSubTab}
            calendarData={Calender}
            setCalender={setCalender}
            setIsReloading={setIsReloading}
            setProgressBar={setProgressBar}
            setMessage={setMessage}
            loginToVTOP={loginToVTOP}
            setAllGradesData={setAllGradesData}
            sethostelData={sethostelData}
            setGradesData={setGradesData}
            setScheduleData={setScheduleData}
            handleLogin={handleLogin}
            moodleData={moodleData}
            setMoodleData={setMoodleData}
            IDs={IDs}
            setIDs={setIDs}
            vitolData={vitolData}
            setVitolData={setVitolData}
            settings={settings}
            setSettings={setSettings}
          />
        </>
      )}

      <Footer isLoggedIn={isLoggedIn} />
    </motion.div>
  );
}
