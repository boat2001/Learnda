// The Bee's face, cut from the home page bee (BeeLesson) so it is the same
// character. `mood` drives small animations: thinking, speaking, listening.
export default function BeeAvatar({ size = 48, mood = 'idle' }) {
  return (
    <svg className={`bee-avatar bee-avatar--${mood}`} width={size} height={size} viewBox="40 90 226 160" aria-hidden="true" focusable="false">
      <g stroke="var(--brand-navy)" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round">
        <g className="bee-avatar__wing bee-avatar__wing--left">
          <ellipse cx="96" cy="160" rx="24" ry="40" transform="rotate(-38 96 160)" fill="var(--brand-orange)" />
          <ellipse cx="88" cy="196" rx="20" ry="27" transform="rotate(-62 88 196)" fill="var(--brand-green)" />
        </g>
        <g className="bee-avatar__wing bee-avatar__wing--right">
          <ellipse cx="210" cy="160" rx="24" ry="40" transform="rotate(38 210 160)" fill="var(--brand-amber)" />
          <ellipse cx="218" cy="196" rx="20" ry="27" transform="rotate(62 218 196)" fill="var(--brand-blue)" />
        </g>
        <path d="M136 140q-8-25-21-28m53 28q8-25 21-28" fill="none" />
        <circle cx="114" cy="111" r="6" fill="var(--brand-navy)" />
        <circle cx="190" cy="111" r="6" fill="var(--brand-navy)" />
        <ellipse cx="153" cy="182" rx="56" ry="50" fill="var(--brand-amber)" />
        <g className="bee-avatar__eyes" fill="var(--brand-navy)" stroke="none">
          <ellipse cx="135" cy="176" rx="6" ry="9" />
          <ellipse cx="171" cy="176" rx="6" ry="9" />
        </g>
        <circle cx="118" cy="193" r="8" fill="var(--brand-orange)" opacity=".5" stroke="none" />
        <circle cx="188" cy="193" r="8" fill="var(--brand-orange)" opacity=".5" stroke="none" />
        <path className="bee-avatar__mouth" d="M140 196q13 14 26 0" fill="none" strokeWidth="4" />
        <ellipse className="bee-avatar__mouth-open" cx="153" cy="200" rx="9" ry="7" fill="var(--brand-navy)" stroke="none" />
      </g>
    </svg>
  );
}
