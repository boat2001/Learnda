import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { useInterfaceStore } from '../../store/interfaceStore';
import { canSwitchInterfaces } from '../../utils/interfaceAccess';
import './AdminInterfaceSwitcher.css';

export default function AdminInterfaceSwitcher() {
  const { user } = useAuth();
  const setView = useInterfaceStore((state) => state.setView);
  const navigate = useNavigate();
  if (!canSwitchInterfaces(user)) return null;

  const choose = (view) => {
    setView(user.id, view);
    navigate('/');
  };

  return (
    <section className="admin-interface" aria-label="Admin interface switcher">
      <span className="admin-interface__label">View as</span>
      <div className="admin-interface__choices" role="group" aria-label="Interface">
        <button type="button" aria-pressed={user.interface_view === 'student'} onClick={() => choose('student')}><span aria-hidden="true">🎒</span> Student</button>
        <button type="button" aria-pressed={user.interface_view === 'teacher'} onClick={() => choose('teacher')}><span aria-hidden="true">🍎</span> Teacher</button>
        <button type="button" disabled title="The parent interface is coming soon"><span aria-hidden="true">👪</span> Parent · Coming soon</button>
      </div>
      <Link to="/admin">Admin dashboard</Link>
    </section>
  );
}
