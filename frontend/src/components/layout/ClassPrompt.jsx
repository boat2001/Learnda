// "Which class are you in?" on first opening the app.
//
// A guest who hasn't picked a class yet is asked once per visit, on Home,
// so the navigation can match their class (Quiz and Games for KG1–B3,
// BECE for JHS and so on). They can pick a class, create an account instead,
// or close it; closing keeps the general navigation until they pick one on
// Learn, Practice or Arena.
import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import FormModal from "../common/FormModal";
import GuestClassPicker from "../../pages/learn/GuestClassPicker";
import { useAuth } from "../../hooks/useAuth";
import { openAuth, readGuestClass, writeGuestClass, writeGuestTerm } from "../../utils/guestProgress";
import "../../pages/learn/ClassPlacementPrompt.css";

const DISMISSED_KEY = "learnda_class_prompt_dismissed";
const SHOW_DELAY_MS = 900;

const wasDismissed = () => {
  try { return window.sessionStorage.getItem(DISMISSED_KEY) === "1"; } catch { return false; }
};
const rememberDismissed = () => {
  try { window.sessionStorage.setItem(DISMISSED_KEY, "1"); } catch { /* storage is optional */ }
};

export default function ClassPrompt() {
  const { isAuthenticated, hasChecked } = useAuth();
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!hasChecked || isAuthenticated || pathname !== "/" || readGuestClass() || wasDismissed()) return undefined;
    const timer = setTimeout(() => setOpen(true), SHOW_DELAY_MS);
    return () => clearTimeout(timer);
  }, [hasChecked, isAuthenticated, pathname]);

  // Signing in from elsewhere closes it: the account knows the class.
  useEffect(() => { if (isAuthenticated) setOpen(false); }, [isAuthenticated]);

  const close = () => {
    rememberDismissed();
    setOpen(false);
  };

  const picked = ({ classLevel, term }) => {
    writeGuestClass(classLevel);
    writeGuestTerm(term);
    setOpen(false);
  };

  const register = () => {
    rememberDismissed();
    setOpen(false);
    openAuth("register");
  };

  const teacher = () => {
    rememberDismissed();
    setOpen(false);
    openAuth("teacher");
  };

  return (
    <FormModal
      isOpen={open}
      onClose={close}
      title="🎒 Which class are you in?"
      subtitle="We’ll set up Learnda for your class: the right lessons, games and practice."
      modalClassName="ct-modal"
    >
      <GuestClassPicker onDone={picked} />
      <p className="class-prompt__or">
        <span>or</span>
      </p>
      <button type="button" className="btn btn-secondary class-prompt__register" onClick={register}>
        ✨ Create a free account and tell us there
      </button>
      <button type="button" className="class-prompt__teacher" onClick={teacher}>
        🍎 I’m a teacher
      </button>
    </FormModal>
  );
}
