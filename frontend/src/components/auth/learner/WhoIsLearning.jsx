// "Who's learning?": the accounts this device remembers. Tap your photo;
// Class 4 and above then enter their PIN, younger learners go straight in.
import { useEffect, useState } from 'react';
import { FiArrowLeft, FiLock, FiPlus, FiSearch, FiTrash2 } from 'react-icons/fi';
import learnerAccessApi from '../../../services/learnerAccessApi';
import { applyFreshCards, forgetAccount, listDeviceAccounts, rememberAccount } from '../../../utils/deviceAccounts';
import { AccountAvatar, PinCreate, PinPad, classLabel } from './pieces';

const lockMessage = (until) => {
  const minutes = Math.max(1, Math.ceil((new Date(until).getTime() - Date.now()) / 60000));
  return `Too many wrong tries. Try again in ${minutes} minute${minutes === 1 ? '' : 's'}, or ask a parent to help.`;
};

const isLocked = (account) => account?.locked_until && new Date(account.locked_until).getTime() > Date.now();

export default function WhoIsLearning({ onSignedIn, onAddAccount, onFindAccount }) {
  const [accounts, setAccounts] = useState(listDeviceAccounts);
  const [selected, setSelected] = useState(null);
  const [mode, setMode] = useState('pick'); // pick | pin | setup | manage
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [padKey, setPadKey] = useState(0);

  // Bring photos, classes and PIN needs up to date; drop accounts removed elsewhere.
  useEffect(() => {
    const stored = listDeviceAccounts();
    if (!stored.length) return undefined;
    let cancelled = false;
    learnerAccessApi.accounts(stored.map((a) => a.token))
      .then((cards) => { if (!cancelled && Array.isArray(cards)) setAccounts(applyFreshCards(cards)); })
      .catch(() => {}); // offline: the stored cards still work
    return () => { cancelled = true; };
  }, []);

  const back = () => {
    setSelected(null);
    setMode('pick');
    setError('');
  };

  const unlock = async (account, secret = {}) => {
    setBusy(true);
    setError('');
    try {
      const response = await learnerAccessApi.unlock(account.token, secret);
      rememberAccount(response.device_account);
      onSignedIn(response);
    } catch (err) {
      setPadKey((k) => k + 1);
      switch (err.code) {
        case 'PIN_REQUIRED':
          setMode('pin');
          break;
        case 'PIN_SETUP_REQUIRED':
          setMode('setup');
          break;
        case 'PIN_INCORRECT':
          setError(err.attemptsLeft > 0
            ? `That PIN is not right. ${err.attemptsLeft} ${err.attemptsLeft === 1 ? 'try' : 'tries'} left.`
            : err.message);
          break;
        case 'PIN_LOCKED':
          setError(lockMessage(err.lockedUntil));
          break;
        case 'DEVICE_FORGOTTEN':
          forgetAccount(account.user_id);
          setAccounts(listDeviceAccounts());
          back();
          setError(`${account.name} was removed from this device. Use "Find my account" to add it again.`);
          break;
        default:
          setError(err.message);
      }
    } finally {
      setBusy(false);
    }
  };

  const choose = (account) => {
    if (mode === 'manage') return;
    setSelected(account);
    setError('');
    if (!account.pin_required) {
      void unlock(account);
    } else if (account.needs_pin_setup) {
      setMode('setup');
    } else {
      setMode('pin');
      if (isLocked(account)) setError(lockMessage(account.locked_until));
    }
  };

  const remove = async (account) => {
    if (!window.confirm(`Remove ${account.name} from this device? They can come back with their Learnda ID or the parent's phone.`)) return;
    forgetAccount(account.user_id);
    setAccounts(listDeviceAccounts());
    void learnerAccessApi.forget(account.token);
  };

  if (selected && (mode === 'pin' || mode === 'setup')) {
    return (
      <div className="la-screen">
        <div className="la-headrow la-headrow--who">
          <button type="button" className="la-back" onClick={back} aria-label="Not you? Pick another account"><FiArrowLeft aria-hidden="true" /> <span>Not you?</span></button>
          <div className="la-who">
            <AccountAvatar name={selected.name} url={selected.avatar_url} size="lg" />
            <h2 className="la-title">Hi, {selected.name.split(' ')[0]}!</h2>
          </div>
        </div>
        {mode === 'setup' ? (
          <>
            <p className="la-lead">You are in {classLabel(selected.class_level)} now, so your account needs a PIN.</p>
            <PinCreate busy={busy} error={error} onDone={(pin) => unlock(selected, { newPin: pin })} />
          </>
        ) : (
          <>
            <p className="la-lead"><FiLock aria-hidden="true" /> Enter your PIN</p>
            <PinPad key={padKey} busy={busy || isLocked(selected)} onComplete={(pin) => unlock(selected, { pin })} />
            {error ? <p className="la-error" role="alert">{error}</p> : null}
            <button type="button" className="la-link la-center" onClick={() => onFindAccount('phone')}>
              Forgot your PIN? A parent can make a new one
            </button>
          </>
        )}
      </div>
    );
  }

  return (
    <div className="la-screen">
      <h2 className="la-title">Who&apos;s learning?</h2>
      <ul className="la-accounts">
        {accounts.map((account) => (
          <li key={account.user_id}>
            <button
              type="button"
              className="la-account"
              onClick={() => choose(account)}
              disabled={busy || mode === 'manage'}
            >
              <AccountAvatar name={account.name} url={account.avatar_url} />
              <span className="la-account__text">
                <span className="la-account__name">{account.name}</span>
                <span className="la-account__meta">
                  {classLabel(account.class_level)}
                  {account.pin_required ? <> · <FiLock aria-label="PIN" /></> : null}
                </span>
              </span>
            </button>
            {mode === 'manage' ? (
              <button type="button" className="la-icon-btn" onClick={() => remove(account)} aria-label={`Remove ${account.name} from this device`}>
                <FiTrash2 aria-hidden="true" />
              </button>
            ) : null}
          </li>
        ))}
      </ul>
      {busy && !selected ? <p className="la-hint la-center">Opening…</p> : null}
      {error ? <p className="la-error" role="alert">{error}</p> : null}

      {mode === 'manage' ? (
        <button type="button" className="la-btn la-btn--secondary" onClick={() => setMode('pick')}>Done</button>
      ) : (
        <div className="la-stack">
          <button type="button" className="la-btn la-btn--secondary" onClick={onAddAccount}>
            <FiPlus aria-hidden="true" /> Register another learner
          </button>
          <button type="button" className="la-btn la-btn--ghost" onClick={() => onFindAccount()}>
            <FiSearch aria-hidden="true" /> My account is not here
          </button>
          {accounts.length ? (
            <button type="button" className="la-link la-center" onClick={() => { setMode('manage'); setError(''); }}>
              Remove an account from this device
            </button>
          ) : null}
        </div>
      )}
    </div>
  );
}
