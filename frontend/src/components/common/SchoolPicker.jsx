// Type-ahead school field. Suggests schools from Learnda's Ghana schools
// directory (GET /api/schools/search) as the learner types, closest to their
// stage first. Anything typed is still accepted: the directory is large but not
// complete, so a school that is not listed is saved exactly as written.
import { useEffect, useId, useRef, useState } from 'react';
import { MdSchool } from 'react-icons/md';
import api from '../../services/api';
import './SchoolPicker.css';

const SEARCH_DELAY_MS = 180;

const describe = (school) => [school.town, school.district, school.region].filter(Boolean)
  .filter((part, index, all) => all.indexOf(part) === index).join(' · ');

export default function SchoolPicker({
  value = '',
  onChange,
  levelGroup = null,
  region = null,
  placeholder = "Type your school's name",
  inputId,
  inputClassName,
  ariaLabel,
  required = false,
  disabled = false,
  autoFocus = false,
  maxLength = 160,
}) {
  const listId = useId();
  const [results, setResults] = useState([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [loading, setLoading] = useState(false);
  const [attribution, setAttribution] = useState('');
  const latest = useRef(0);
  const picked = useRef(null); // the name last chosen from the list, so it is not searched again

  useEffect(() => {
    const query = value.trim();
    if (query.length < 2 || query === picked.current) {
      setResults([]);
      setLoading(false);
      return undefined;
    }
    const ticket = ++latest.current;
    setLoading(true);
    const timer = setTimeout(async () => {
      const params = new URLSearchParams({ q: query, limit: '8' });
      if (levelGroup) params.set('level', levelGroup);
      if (region) params.set('region', region);
      try {
        const response = await api.request(`/schools/search?${params}`, {
          cacheTtlMs: 10 * 60 * 1000, silent: true, allowFailure: true,
        });
        if (ticket !== latest.current) return;
        setResults(response?.data?.schools || []);
        setAttribution(response?.data?.attribution || '');
        setActive(-1);
      } catch {
        if (ticket === latest.current) setResults([]);
      } finally {
        if (ticket === latest.current) setLoading(false);
      }
    }, SEARCH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [value, levelGroup, region]);

  const choose = (school) => {
    picked.current = school.name;
    onChange(school.name, school);
    setOpen(false);
    setResults([]);
  };

  const onKeyDown = (event) => {
    if (!open || !results.length) {
      if (event.key === 'ArrowDown' && results.length) setOpen(true);
      return;
    }
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActive((index) => (index + 1) % results.length);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActive((index) => (index <= 0 ? results.length - 1 : index - 1));
    } else if (event.key === 'Enter' && active >= 0) {
      event.preventDefault();
      choose(results[active]);
    } else if (event.key === 'Escape') {
      setOpen(false);
    }
  };

  const showList = open && value.trim().length >= 2 && value.trim() !== picked.current;

  return (
    <div className="school-picker">
      <input
        id={inputId}
        className={inputClassName}
        type="text"
        role="combobox"
        aria-label={ariaLabel}
        aria-autocomplete="list"
        aria-expanded={showList && results.length > 0}
        aria-controls={listId}
        aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
        autoComplete="off"
        value={value}
        maxLength={maxLength}
        placeholder={placeholder}
        required={required}
        disabled={disabled}
        autoFocus={autoFocus}
        onChange={(event) => {
          picked.current = null;
          onChange(event.target.value, null);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={onKeyDown}
      />

      {showList && (
        <div className="school-picker__panel">
          {results.length > 0 && (
            <ul id={listId} role="listbox" className="school-picker__list" aria-label="Matching schools">
              {results.map((school, index) => (
                <li
                  key={school.id}
                  id={`${listId}-${index}`}
                  role="option"
                  aria-selected={index === active}
                  className={`school-picker__option${index === active ? ' is-active' : ''}`}
                  // Keep focus in the input so the list does not close first.
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => choose(school)}
                  onMouseEnter={() => setActive(index)}
                >
                  <MdSchool className="school-picker__icon" aria-hidden="true" />
                  <span className="school-picker__text">
                    <span className="school-picker__name">{school.name}</span>
                    <span className="school-picker__where">
                      {describe(school)}
                      {school.levels.length ? ` · ${school.levels.join(', ')}` : ''}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          )}
          <p className="school-picker__hint" aria-live="polite">
            {loading && !results.length
              ? 'Looking for your school…'
              : results.length
                ? 'Not in the list? Keep typing. We will save the name as you write it.'
                : 'No match yet. That is fine: we will save the name as you write it.'}
          </p>
          {attribution && results.length > 0 && <p className="school-picker__credit">Schools list: {attribution}</p>}
        </div>
      )}
    </div>
  );
}
