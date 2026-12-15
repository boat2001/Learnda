import { BRAND_NAME, BRAND_TAGLINE } from '../../constants/brand';

// Sign-in stays free of emoji, so the tagline drops the one it has elsewhere.
const TAGLINE = BRAND_TAGLINE.replace(/\s*\p{Extended_Pictographic}\uFE0F?/gu, '');

export default function AuthBrand({ onClose }) {
  return (
    <header className="auth-shell-header">
      <span className="auth-brand">
        <span className="auth-brand-logo"><img src={`${import.meta.env.BASE_URL}learnda-logo.webp`} alt="" width="44" height="44" /></span>
        <span className="auth-brand-copy">
          <span className="auth-brand-text">{BRAND_NAME}</span>
          <span className="auth-brand-tagline">{TAGLINE}</span>
        </span>
      </span>
      {onClose ? <button className="close-btn" type="button" onClick={onClose} aria-label="Close authentication">&times;</button> : null}
    </header>
  );
}
