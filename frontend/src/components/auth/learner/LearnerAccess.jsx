// How learners get in: the accounts remembered on this device, registration,
// or finding an account on a new device. There is no email or Google here.
import { useState } from 'react';
import { useAuthStore } from '../../../store/authStore';
import { hasDeviceAccounts } from '../../../utils/deviceAccounts';
import { markDeviceKnown } from '../../../utils/deviceFamiliarity';
import WhoIsLearning from './WhoIsLearning';
import { announceSignedIn } from '../WelcomeToast';
import LearnerRegister from './LearnerRegister';
import FindAccount from './FindAccount';
import './LearnerAccess.css';

const firstScreen = (mode) => {
  if (mode === 'register') return 'register';
  return hasDeviceAccounts() ? 'picker' : 'find';
};

export default function LearnerAccess({ mode = 'login', onAuthSuccess }) {
  const startSession = useAuthStore((state) => state.startSession);
  const [screen, setScreen] = useState(() => firstScreen(mode));
  const [findMethod, setFindMethod] = useState('id');
  const [error, setError] = useState('');

  const signedIn = (response) => {
    const result = startSession(response);
    if (!result.success) {
      setError('We could not open the account. Please try again.');
      return;
    }
    markDeviceKnown();
    announceSignedIn({ name: response.user?.full_name, teacher: response.user?.role === 'lecturer', fresh: screen === 'register' });
    onAuthSuccess?.(result.next_step);
  };

  const backToStart = hasDeviceAccounts() ? () => setScreen('picker') : null;
  const find = (method = 'id') => { setFindMethod(method); setScreen('find'); };

  return (
    <div className="la-root">
      {screen === 'picker' ? (
        <WhoIsLearning
          onSignedIn={signedIn}
          onAddAccount={() => setScreen('register')}
          onFindAccount={find}
        />
      ) : null}
      {screen === 'register' ? (
        <LearnerRegister
          onSignedIn={signedIn}
          onBack={backToStart || (() => setScreen('find'))}
          onFindAccount={() => find()}
        />
      ) : null}
      {screen === 'find' ? (
        <>
          <FindAccount
            key={findMethod}
            initialMethod={findMethod}
            onSignedIn={signedIn}
            onBack={backToStart}
            onRegister={() => setScreen('register')}
          />
          <div className="la-stack la-footer-actions">
            <button type="button" className="la-btn la-btn--secondary" onClick={() => setScreen('register')}>
              New to Learnda? Register
            </button>
          </div>
        </>
      ) : null}
      {error ? <p className="la-error" role="alert">{error}</p> : null}
    </div>
  );
}
