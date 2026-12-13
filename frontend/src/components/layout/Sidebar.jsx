import { NavLink } from "react-router-dom";
import { MdLogin } from "react-icons/md";
import { useAuth } from "../../hooks/useAuth";
import { useNav } from "./navItems";
import "./Sidebar.css";

function SidebarLink({ item, isOpen }) {
  return (
    <NavLink
      to={item.path}
      end={item.end}
      className={({ isActive }) => `sidebar__link${isActive ? " is-active" : ""}`}
      title={!isOpen ? item.name : undefined}
    >
      {({ isActive }) => {
        const Icon = isActive && item.activeIcon ? item.activeIcon : item.icon;
        return (
          <>
            <span className="sidebar__icon" aria-hidden="true"><Icon /></span>
            <span className="sidebar__label">{item.name}</span>
          </>
        );
      }}
    </NavLink>
  );
}

export default function Sidebar({ isOpen }) {
  const { user } = useAuth();
  const { items: primary, always: more } = useNav();

  const openSignIn = () => {
    window.dispatchEvent(new CustomEvent("openAuthModal", { detail: "login" }));
  };

  return (
    <aside className={`sidebar ${isOpen ? "is-open" : "is-collapsed"}`} aria-label="Main">
      <nav className="sidebar__nav">
        <ul className="sidebar__list">
          {primary.map((item) => (
            <li key={item.key}><SidebarLink item={item} isOpen={isOpen} /></li>
          ))}
        </ul>

        {/* "More": Settings and Help. Everything else is in the list above
            (the phone tucks items past the fourth under its More tab). */}
        <div className="sidebar__more">
          <p className="sidebar__heading" id="sidebar-more">More</p>
          <span className="sidebar__divider" aria-hidden="true" />
          <ul className="sidebar__list sidebar__list--secondary" aria-labelledby="sidebar-more">
            {more.map((item) => (
              <li key={item.key}><SidebarLink item={item} isOpen={isOpen} /></li>
            ))}
          </ul>
        </div>
      </nav>

      {!user && (
        <button type="button" className="sidebar__signin" onClick={openSignIn} title={!isOpen ? "Log in" : undefined}>
          <MdLogin aria-hidden="true" />
          <span className="sidebar__label">Log in</span>
        </button>
      )}

      <span className="kente-band sidebar__band" aria-hidden="true" />
    </aside>
  );
}
