import { BRAND_NAME, BRAND_TAGLINE } from '../../constants/brand';

export default function AuthBrand({ onClose }) {
  return (
    <header className="auth-shell-header">
      <span className="auth-brand">
        <span className="auth-brand-logo"><img src={`${import.meta.env.BASE_URL}learnda-logo.webp`} alt="" width="44" height="44" /></span>
        <span className="auth-brand-copy">
          <span className="auth-brand-text">{BRAND_NAME}</span>
          <span className="auth-brand-tagline">{BRAND_TAGLINE}</span>
        </span>
      </span>
      {onClose ? <button className="close-btn" type="button" onClick={onClose} aria-label="Close authentication">&times;</button> : null}
    </header>
  );
}
