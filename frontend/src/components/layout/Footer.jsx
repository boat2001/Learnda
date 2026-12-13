// Site footer.
//
// Learning feedback, education resources, help, policies, and social links.
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { FaFacebookF, FaInstagram, FaTiktok, FaXTwitter, FaYoutube, FaWhatsapp } from "react-icons/fa6";
import { FiArrowUp, FiInfo, FiBookOpen, FiDownload, FiUsers, FiMail, FiAlertCircle, FiShield, FiSmile, FiFileText, FiGrid, FiHome, FiMap, FiTarget, FiCheckSquare, FiMessageSquare, FiHeart, FiEye } from "react-icons/fi";
import "./Footer.css";
import PlatformRating from './PlatformRating';
import { BRAND_NAME, BRAND_TAGLINE } from '../../constants/brand';

const LOGO_SRC = `${import.meta.env.BASE_URL}learnda-logo.webp`;

const LINK_GROUPS = [
  {
    title: "Learnda",
    links: [
      { to: "/about", label: "About Us", Icon: FiInfo },
      { to: "/user-manual", label: "User Guide", Icon: FiBookOpen },
      { to: "/download", label: "Get the App", Icon: FiDownload },
      { to: "/team", label: "Our Team", Icon: FiUsers },
      { to: "/roadmap", label: "Roadmap", Icon: FiMap },
    ],
  },
  {
    title: "Academics",
    links: [
      { to: "/curriculums", label: "Curricula", Icon: FiGrid },
      { to: "/schools", label: "Schools", Icon: FiHome },
      { to: "/education-policies", label: "GES & MoE", Icon: FiFileText },
      { to: "/study-tips", label: "Study Tips", Icon: FiTarget },
      { to: "/exam-preparation", label: "Exam Prep", Icon: FiCheckSquare },
    ],
  },
  {
    title: "Support",
    links: [
      { to: "/partnerships", label: "Partnerships", Icon: FiUsers },
      { to: "/contact", label: "Contact Us", Icon: FiMail },
      { to: "/report", label: "Report an Issue", Icon: FiAlertCircle },
      { to: "/feature-requests", label: "Suggestions", Icon: FiMessageSquare },
      { to: "/contribute", label: "Contribute", Icon: FiHeart },
    ],
  },
  {
    title: "Policies",
    links: [
      { to: "/privacy", label: "Privacy", Icon: FiShield },
      { to: "/child-safety", label: "Child Safety", Icon: FiSmile },
      { to: "/terms", label: "Terms of Use", Icon: FiFileText },
      { to: "/community-guidelines", label: "Community", Icon: FiUsers },
      { to: "/accessibility", label: "Accessibility", Icon: FiEye },
    ],
  },
];

const SOCIALS = [
  { href: "https://www.facebook.com/learnda", label: "Facebook", Icon: FaFacebookF },
  { href: "https://whatsapp.com/channel/learnda", label: "WhatsApp", Icon: FaWhatsapp },
  { href: "https://www.youtube.com/@learnda", label: "YouTube", Icon: FaYoutube },
  { href: "https://tiktok.com/@learnda", label: "TikTok", Icon: FaTiktok },
  { href: "https://x.com/learnda", label: "X", Icon: FaXTwitter },
  { href: "https://instagram.com/learnda", label: "Instagram", Icon: FaInstagram },
];

export default function Footer() {
  const [showBackToTop, setShowBackToTop] = useState(false);

  useEffect(() => {
    const update = () => setShowBackToTop(window.scrollY > 600);
    update();
    window.addEventListener("scroll", update, { passive: true });
    return () => window.removeEventListener("scroll", update);
  }, []);

  return (
    <>
      <footer className="footer">
        <div className="footer__inner">
          <div className="footer__brand">
            <Link to="/" className="footer__logo" aria-label="Learnda home">
              <img src={LOGO_SRC} alt="" width="44" height="44" />
              <span className="footer__brand-copy">
                <span className="footer__brand-name">{BRAND_NAME}</span>
                <span className="footer__tagline">{BRAND_TAGLINE}</span>
              </span>
            </Link>
            <PlatformRating />
          </div>

          <nav className="footer__links" aria-label="Footer">
            {LINK_GROUPS.map((group) => (
              <div key={group.title} className="footer__group" data-group={group.title}>
                <h2 className="footer__group-title">{group.title}</h2>
                <ul>
                  {group.links.map((link) => (
                    <li key={link.to}><Link to={link.to}><link.Icon aria-hidden="true" />{link.label}</Link></li>
                  ))}
                </ul>
              </div>
            ))}
          </nav>
        </div>

        <div className="footer__bottom">
          <p className="footer__legal">
          &copy; {new Date().getFullYear()} Learnda. Made with Love💝 for our Learners.
          </p>
          <ul className="footer__socials" aria-label="Learnda on social media">
            {SOCIALS.map(({ href, label, Icon }) => (
              <li key={label}>
                <a href={href} aria-label={label} target="_blank" rel="noopener noreferrer"><Icon aria-hidden="true" /></a>
              </li>
            ))}
          </ul>
        </div>
      </footer>

      <button
        className={`back-to-top ${showBackToTop ? "visible" : ""}`}
        onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
        aria-label="Back to top"
        type="button"
      >
        <FiArrowUp aria-hidden="true" />
      </button>
    </>
  );
}
