import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { useInterfaceStore } from '../../store/interfaceStore';
import { canSwitchInterfaces } from '../../utils/interfaceAccess';

export default function AdminInterfaceSwitcher({ onChoose }) {
  const { user } = useAuth();
  const setView = useInterfaceStore((state) => state.setView);
  const navigate = useNavigate();
  if (!canSwitchInterfaces(user)) return null;

  const choose = (view) => {
    setView(user.id, view);
    onChoose?.();
    navigate('/');
  };

  return (
    <div className="account-interface" role="group" aria-label="View as">
      <button className="account-item" type="button" aria-pressed={user.interface_view === 'student'} onClick={() => choose('student')}><span className="account-item__emoji" aria-hidden="true">🎒</span> Student view{user.interface_view === 'student' ? ' ✓' : ''}</button>
      <button className="account-item" type="button" aria-pressed={user.interface_view === 'teacher'} onClick={() => choose('teacher')}><span className="account-item__emoji" aria-hidden="true">🍎</span> Teacher view{user.interface_view === 'teacher' ? ' ✓' : ''}</button>
      <button className="account-item" type="button" disabled title="The parent interface is coming soon"><span className="account-item__emoji" aria-hidden="true">👪</span> Parent · Coming soon</button>
    </div>
  );
}
