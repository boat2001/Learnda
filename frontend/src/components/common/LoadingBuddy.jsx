import { useEffect, useState } from 'react';
import BeeAvatar from '../bee/BeeAvatar';
import './LoadingBuddy.css';

export default function LoadingBuddy({ label = 'Getting your learning space ready', compact = false }) {
  const [slow, setSlow] = useState(false);
  useEffect(() => { const timer = setTimeout(() => setSlow(true), 15000); return () => clearTimeout(timer); }, []);
  return (
    <div className={`loading-buddy${compact ? ' loading-buddy--compact' : ''}`} role="status" aria-live="polite">
      <span className="loading-buddy__bee" aria-hidden="true"><BeeAvatar size={56} mood="happy" /></span>
      <div className="loading-buddy__copy">
        <strong>{label || 'Getting things ready'}</strong>
        <span>{slow ? 'Taking a little longer. Lessons on your device still work.' : 'A little buzz, then off we go!'}</span>
        {slow && <a href="/offline">See what’s ready without internet</a>}
      </div>
      <span className="loading-buddy__dots" aria-hidden="true"><i /><i /><i /></span>
    </div>
  );
}
