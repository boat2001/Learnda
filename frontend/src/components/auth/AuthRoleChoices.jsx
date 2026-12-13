export const AUTH_ROLES = [
  { value: 'student', emoji: '🎒', label: 'I am a student', description: 'I will set up my own account. I need my parent’s phone number.' },
  { value: 'parent', emoji: '👪', label: 'I am a parent or guardian', description: 'I am setting up an account for my child or ward.' },
  { value: 'teacher', emoji: '🍎', label: 'I am a teacher', description: 'I will create a teacher account with my school, classes and subjects.' },
];

export const openTeacherRegistration = () => window.dispatchEvent(new CustomEvent('openAuthModal', { detail: 'teacher-register' }));

export default function AuthRoleChoices({ onSelect, options = AUTH_ROLES, disabled = false }) {
  return (
    <div className="auth-role-choices la-stack" role="group" aria-label="Choose your account type">
      {options.map(({ value, emoji, label, description }) => (
        <button key={value} type="button" className="auth-role-choice la-choice" disabled={disabled} onClick={() => onSelect(value)}>
          <span className="auth-role-choice__icon" aria-hidden="true">{emoji}</span>
          <span className="auth-role-choice__copy"><strong>{label}</strong><span>{description}</span></span>
        </button>
      ))}
    </div>
  );
}
