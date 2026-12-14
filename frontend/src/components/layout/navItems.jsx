// One navigation model for the sidebar (tablet/desktop) and the bottom bar
// (phone), so the two can never drift apart.
//
// The items follow the learner's class, because each stage needs different
// things. In order:
//   before we know the class  Home, Learn, Practice, Arena
//   KG1–B3                     Home, Learn, Quiz, Games, My progress
//   B4–B6                      Home, Learn, Practice, Arena, My progress
//   JHS                        Home, Learn, Practice, Arena, BECE, My progress
//   SHS                        Home, Learn, Practice, Arena, WASSCE, My progress
//   teachers                   Home, Lessons, Assessment, TLRs, Files & Resources, Past Questions
// Settings and Help always sit under More. (My progress needs an account.)
//
// The phone's bottom bar always has five slots: the first four items, then
// More, which holds the rest plus Settings and Help. The sidebar (tablet and
// up) has room, so it lists every item and keeps only Settings and Help
// under More.
// Groups, Community and Classroom come later.
import { useEffect, useState } from "react";
import {
  MdHome,
  MdOutlineHome,
  MdMenuBook,
  MdOutlineMenuBook,
  MdEditNote,
  MdEmojiEvents,
  MdOutlineEmojiEvents,
  MdQuiz,
  MdOutlineQuiz,
  MdSportsEsports,
  MdOutlineSportsEsports,
  MdSchool,
  MdOutlineSchool,
  MdInsights,
  MdAutoStories,
  MdOutlineAutoStories,
  MdAssignment,
  MdOutlineAssignment,
  MdLibraryBooks,
  MdOutlineLibraryBooks,
  MdFolderOpen,
  MdSettings,
  MdHelpOutline,
} from "react-icons/md";
import { getLevelGroup } from "../../constants/education";
import { useAuth } from "../../hooks/useAuth";
import { GUEST_CLASS_EVENT, readGuestClass } from "../../utils/guestProgress";

const ITEMS = {
  home: { key: "home", name: "Home", path: "/", icon: MdOutlineHome, activeIcon: MdHome, end: true },
  learn: { key: "learn", name: "Learn", path: "/learn", icon: MdOutlineMenuBook, activeIcon: MdMenuBook },
  practice: { key: "practice", name: "Practice", path: "/practice", icon: MdEditNote, activeIcon: MdEditNote },
  quiz: { key: "quiz", name: "Quiz", path: "/practice", icon: MdOutlineQuiz, activeIcon: MdQuiz },
  arena: { key: "arena", name: "Arena", path: "/arena", icon: MdOutlineEmojiEvents, activeIcon: MdEmojiEvents },
  games: { key: "games", name: "Games", path: "/games", icon: MdOutlineSportsEsports, activeIcon: MdSportsEsports },
  bece: { key: "bece", name: "BECE", path: "/bece", icon: MdOutlineSchool, activeIcon: MdSchool },
  wassce: { key: "wassce", name: "WASSCE", path: "/wassce", icon: MdOutlineSchool, activeIcon: MdSchool },
  lessons: { key: "lessons", name: "Lessons", path: "/teach/lessons", icon: MdOutlineAutoStories, activeIcon: MdAutoStories },
  assessment: { key: "assessment", name: "Assessment", path: "/teach/assessment", icon: MdOutlineAssignment, activeIcon: MdAssignment },
  tlrs: { key: "tlrs", name: "TLRs", path: "/teach/tlrs", icon: MdOutlineLibraryBooks, activeIcon: MdLibraryBooks },
  files: { key: "files", name: "Files & Resources", shortName: "Files", path: "/files", icon: MdFolderOpen },
  pastQuestions: { key: "past-questions", name: "Past Questions", shortName: "Past Qs", path: "/past-questions", icon: MdEditNote },
  progress: { key: "progress", name: "My progress", path: "/progress", icon: MdInsights, requiresAuth: true },
  settings: { key: "settings", name: "Settings", path: "/settings", icon: MdSettings },
  offline: { key: 'offline', name: 'Offline school bag', path: '/offline', icon: MdFolderOpen },
  help: { key: "help", name: "Help", path: "/user-manual", icon: MdHelpOutline },
};

const ITEMS_BY_BAND = {
  none: ["home", "learn", "practice", "arena"],
  early: ["home", "learn", "quiz", "games", "progress"],
  primary: ["home", "learn", "practice", "arena", "progress"],
  jhs: ["home", "learn", "practice", "arena", "bece", "progress"],
  shs: ["home", "learn", "practice", "arena", "wassce", "progress"],
  teacher: ["home", "lessons", "assessment", "tlrs", "files", "pastQuestions"],
};
/** Always under More, on every screen. */
const ALWAYS_MORE = ["offline", "settings", "help"];
/** Slots on the phone's bottom bar before More. */
export const BAR_SLOTS = 4;

/** Teachers are stored with the 'lecturer' role. */
export const isTeacher = (user) => user?.role === "lecturer" || (user?.role === 'admin' && user?.is_superadmin && user?.interface_view === 'teacher');

/** KG1–B3 learn through play: Quiz and Games instead of Practice and Arena. */
const EARLY_CLASSES = new Set(["KG1", "KG2", "B1", "B2", "B3"]);

/** Which navigation a class gets: none (class unknown), early, primary, jhs or shs. */
export function navBand(classCode) {
  if (!classCode) return "none";
  if (EARLY_CLASSES.has(classCode)) return "early";
  const group = getLevelGroup(classCode);
  if (group === "JHS") return "jhs";
  if (group === "SHS") return "shs";
  if (group === "PRIMARY") return "primary";
  return "none";
}

const pick = (keys, user) => keys.map((key) => ITEMS[key]).filter((item) => !item.requiresAuth || user);

const bandFor = (user, classCode) => (isTeacher(user) ? "teacher" : navBand(classCode));
/** Every item for this person, in order (Settings and Help excluded). */
export const getNavItems = (user, classCode) => pick(ITEMS_BY_BAND[bandFor(user, classCode)], user);
/** Settings and Help. */
export const getAlwaysMore = (user) => pick(ALWAYS_MORE, user);

/**
 * The class the navigation follows: a learner's own class, or the class a
 * guest picked (it updates the moment they pick one).
 */
export function useNavClass() {
  const { user, isAuthenticated } = useAuth();
  const [guestClass, setGuestClass] = useState(() => readGuestClass());

  useEffect(() => {
    const sync = () => setGuestClass(readGuestClass());
    window.addEventListener(GUEST_CLASS_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(GUEST_CLASS_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  if (isAuthenticated) return user?.academic_profile?.class_level || user?.class_level || null;
  return guestClass;
}

/**
 * The nav items for whoever is using the app right now.
 *   items      everything (the sidebar's main list)
 *   always     Settings and Help (the sidebar's More)
 *   bar        the first four (the phone's bottom bar)
 *   barMore    the rest, then Settings and Help (the phone's More sheet)
 */
export function useNav() {
  const { user, isAuthenticated } = useAuth();
  const classCode = useNavClass();
  const signedIn = isAuthenticated ? user : null;
  const items = getNavItems(signedIn, classCode);
  const always = getAlwaysMore(signedIn);
  return {
    classCode,
    band: bandFor(signedIn, classCode),
    items,
    always,
    bar: items.slice(0, BAR_SLOTS),
    barMore: [...items.slice(BAR_SLOTS), ...always],
  };
}
