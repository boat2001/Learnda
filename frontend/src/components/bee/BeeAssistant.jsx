// The Bee: Learnda's floating learning companion. Lives on every screen,
// sees the page the learner is on, answers by text and voice, listens through
// the mic, and can open pages for the learner.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { FiArrowRight, FiMic, FiRefreshCw, FiSend, FiSquare, FiVolume2, FiVolumeX, FiX } from 'react-icons/fi';
import api, { API_BASE_URL } from '../../services/api';
import { createSpeechQueue, primeAudio, stopSpeaking } from '../../utils/voice';
import { textItems } from '../../utils/speechLanguage';
import { getBeePageContext, onBeeOpenRequest, subscribeBeePageContext } from './beeContext';
import { useVoiceInput } from './useVoiceInput';
import BeeAvatar from './BeeAvatar';
import './BeeAssistant.css';

const HIDDEN_ON = [/^\/admin/, /^\/onboarding/, /^\/arena\/match\//, /^\/auth\//];
const CHAT_KEY = 'learnda.bee.chat';
const VOICE_KEY = 'learnda.bee.voice';
const GREETING = "Hi, I'm Learnda Bee! Ask me about your lesson, or ask me to find something on Learnda.";

const loadChat = () => {
  try {
    return (JSON.parse(sessionStorage.getItem(CHAT_KEY)) || []).filter((m) => m.content && !m.pending);
  } catch { return []; }
};

// The model is asked for plain speech, but tidy any stray markdown.
const tidy = (text) => text.replace(/\*\*(.+?)\*\*/g, '$1').replace(/^#+\s*/gm, '').replace(/^\s*[-*]\s+/gm, '• ');
const forSpeech = (text) => tidy(text).replace(/•\s*/g, '').replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, '').trim();

/**
 * Splits `text` at its last finished sentence (an end mark followed by a
 * space, so "3.5" is never cut). Returns what can be spoken now and the rest.
 */
function takeSentences(text) {
  let cut = 0;
  for (const match of text.matchAll(/[.!?]["')\]]?\s+|\n+/g)) cut = match.index + match[0].length;
  return { sentences: cut ? [text.slice(0, cut)] : [], rest: text.slice(cut) };
}

function suggestionsFor(pathname, page) {
  if (page?.assessment) return ['Give me a hint', 'Explain the question', 'Show me a similar example'];
  if (page?.lessonTitle) return ['Explain this simply', 'Give me an example', 'Quiz me on this'];
  if (pathname.startsWith('/practice')) return ['Which practice should I do?', 'How does practice work?'];
  if (pathname.startsWith('/arena')) return ['How does the Arena work?', 'How do I win more matches?'];
  return ['What should I learn today?', 'Find a lesson on fractions', 'How does Learnda work?'];
}

export default function BeeAssistant() {
  const { pathname, search } = useLocation();
  const navigate = useNavigate();
  const [enabled, setEnabled] = useState(false);
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState(loadChat);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [voiceOn, setVoiceOn] = useState(() => localStorage.getItem(VOICE_KEY) !== 'off');
  const [limit, setLimit] = useState(null); // { code, message }
  const [page, setPage] = useState(getBeePageContext);
  const abortRef = useRef(null);
  const queueRef = useRef(null);
  const listRef = useRef(null);
  const inputRef = useRef(null);
  const sendRef = useRef(() => {});

  const hidden = HIDDEN_ON.some((re) => re.test(pathname));

  useEffect(() => {
    let alive = true;
    fetch(`${API_BASE_URL}/bee/status`, { headers: api.getHeaders() })
      .then((r) => (r.ok ? r.json() : null))
      .then((body) => { if (alive) setEnabled(Boolean(body?.data?.enabled)); })
      .catch(() => {});
    return () => { alive = false; };
  }, []);

  useEffect(() => subscribeBeePageContext(setPage), []);
  useEffect(() => { sessionStorage.setItem(CHAT_KEY, JSON.stringify(messages.slice(-30))); }, [messages]);
  useEffect(() => { localStorage.setItem(VOICE_KEY, voiceOn ? 'on' : 'off'); }, [voiceOn]);
  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages, open]);

  const stopVoice = useCallback(() => {
    queueRef.current?.stop();
    queueRef.current = null;
    setSpeaking(false);
  }, []);

  const stopAll = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    stopVoice();
    setBusy(false);
  }, [stopVoice]);

  useEffect(() => () => stopAll(), [stopAll]);

  const send = useCallback(async (raw) => {
    const text = String(raw || '').trim();
    if (!text || busy) return;
    stopSpeaking();
    if (voiceOn) primeAudio();
    setInput('');
    setLimit(null);

    const history = [...messages, { role: 'user', content: text }];
    setMessages([...history, { role: 'assistant', content: '', pending: true }]);
    setBusy(true);

    const controller = new AbortController();
    abortRef.current = controller;
    let queue = null;
    if (voiceOn) {
      queue = createSpeechQueue({ purpose: 'bee', rate: 1, onLine: (i) => setSpeaking(i >= 0) });
      queueRef.current = queue;
    }

    let reply = '';
    let unspoken = '';
    const actions = [];
    const update = (patch) => setMessages((all) => {
      const next = all.slice();
      next[next.length - 1] = { ...next[next.length - 1], ...patch };
      return next;
    });

    try {
      const pageNow = getBeePageContext() || {};
      const response = await fetch(`${API_BASE_URL}/bee/chat`, {
        method: 'POST',
        headers: { ...api.getHeaders(), Accept: 'text/event-stream' },
        signal: controller.signal,
        body: JSON.stringify({
          messages: history.slice(-16).map(({ role, content }) => ({ role, content })),
          context: { ...pageNow, path: `${pathname}${search}`, title: document.title },
        }),
      });

      if (!response.ok || !response.body) {
        const body = await response.json().catch(() => ({}));
        if (body.code === 'BEE_GUEST_LIMIT' || body.code === 'BEE_DAILY_LIMIT') {
          setLimit({ code: body.code, message: body.error });
          setMessages(history.slice(0, -1));
          queue?.stop();
          return;
        }
        throw new Error(body.error || 'Learnda Bee could not answer.');
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const events = buffer.split('\n\n');
        buffer = events.pop();
        for (const chunk of events) {
          const line = chunk.split('\n').find((l) => l.startsWith('data: '));
          if (!line) continue;
          const event = JSON.parse(line.slice(6));
          if (event.type === 'text') {
            reply += event.text;
            update({ content: tidy(reply).trimStart() });
            if (queue) {
              unspoken += event.text;
              const { sentences, rest } = takeSentences(unspoken);
              // Twi sentences in a reply go to the Twi voice.
              sentences.forEach((s) => textItems(forSpeech(s)).forEach((item) => queue.add(item)));
              unspoken = rest;
            }
          } else if (event.type === 'action') {
            actions.push(event.action);
          } else if (event.type === 'error') {
            throw new Error(event.message);
          }
        }
      }
      if (queue) { textItems(forSpeech(unspoken)).forEach((item) => queue.add(item)); queue.close(); }
      update({ content: tidy(reply).trim(), pending: false, actions });
      const go = actions.find((a) => a.type === 'navigate');
      if (go) navigate(go.path);
    } catch (error) {
      if (controller.signal.aborted) {
        update({ content: tidy(reply).trim() || '(stopped)', pending: false });
      } else {
        queue?.stop();
        update({ content: error.message || 'Something went wrong. Please try again.', pending: false, error: true });
      }
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
      setBusy(false);
    }
  }, [busy, messages, navigate, pathname, search, voiceOn]);
  sendRef.current = send;

  const voice = useVoiceInput({ onFinal: (text) => sendRef.current(text) });

  useEffect(() => onBeeOpenRequest(({ question }) => {
    setOpen(true);
    if (question) sendRef.current(question);
  }), []);

  useEffect(() => {
    if (open) window.setTimeout(() => inputRef.current?.focus(), 50);
  }, [open]);

  const close = () => { setOpen(false); voice.stop(); stopVoice(); };
  const toggleVoice = () => { if (voiceOn) stopVoice(); setVoiceOn(!voiceOn); };
  const newChat = () => { stopAll(); setMessages([]); setLimit(null); };
  const tapMic = () => {
    if (voice.listening) { voice.stop(); return; }
    stopVoice();
    if (voiceOn) primeAudio();
    voice.start();
  };

  const suggestions = useMemo(() => suggestionsFor(pathname, page), [pathname, page]);

  if (!enabled || hidden) return null;

  const mood = voice.listening ? 'listening' : speaking ? 'speaking' : busy ? 'thinking' : 'idle';

  return (
    <div className={`bee-assistant${open ? ' is-open' : ''}`}>
      {open && (
        <section className="bee-panel" role="dialog" aria-label="Learnda Bee, your learning companion" onKeyDown={(e) => { if (e.key === 'Escape') close(); }}>
          <header className="bee-panel__head">
            <BeeAvatar mood={mood} size={40} />
            <div className="bee-panel__title">
              <strong>Learnda Bee</strong>
              <span>{voice.listening ? 'Listening…' : speaking ? 'Speaking…' : busy ? 'Thinking…' : page?.lessonTitle ? `Helping with ${page.lessonTitle}` : 'Your learning companion'}</span>
            </div>
            <button type="button" className="bee-icon-btn" onClick={toggleVoice} aria-pressed={voiceOn} title={voiceOn ? 'Mute Learnda Bee' : 'Let Learnda Bee speak'}>
              {voiceOn ? <FiVolume2 aria-hidden="true" /> : <FiVolumeX aria-hidden="true" />}
              <span className="sr-only">{voiceOn ? 'Mute Learnda Bee' : 'Let Learnda Bee speak'}</span>
            </button>
            <button type="button" className="bee-icon-btn" onClick={newChat} title="New chat">
              <FiRefreshCw aria-hidden="true" /><span className="sr-only">New chat</span>
            </button>
            <button type="button" className="bee-icon-btn" onClick={close} title="Close">
              <FiX aria-hidden="true" /><span className="sr-only">Close Learnda Bee</span>
            </button>
          </header>

          <div className="bee-panel__list" ref={listRef} aria-live="polite">
            {messages.length === 0 && <p className="bee-msg bee-msg--assistant">{GREETING}</p>}
            {messages.map((m, i) => (
              <div key={i} className={`bee-msg bee-msg--${m.role}${m.error ? ' is-error' : ''}`}>
                {m.pending && !m.content ? <span className="bee-dots" aria-label="Learnda Bee is thinking"><i /><i /><i /></span> : m.content}
                {(m.actions || []).filter((a) => a.type === 'navigate').map((a) => (
                  <Link key={a.path} to={a.path} className="bee-action">{a.label} <FiArrowRight aria-hidden="true" /></Link>
                ))}
              </div>
            ))}
            {limit && (
              <div className="bee-msg bee-msg--assistant bee-limit">
                {limit.message}
                {limit.code === 'BEE_GUEST_LIMIT' && <Link to="/register" className="bee-action" onClick={close}>Create a free account <FiArrowRight aria-hidden="true" /></Link>}
              </div>
            )}
          </div>

          {!busy && !limit && (
            <div className="bee-suggestions">
              {suggestions.map((s) => <button key={s} type="button" onClick={() => send(s)}>{s}</button>)}
            </div>
          )}

          {voice.error && <p className="bee-panel__note">{voice.error}</p>}

          <form className="bee-panel__input" onSubmit={(e) => { e.preventDefault(); send(input); }}>
            <textarea
              ref={inputRef}
              rows={1}
              value={voice.listening ? voice.interim : input}
              placeholder={voice.listening ? 'Listening…' : 'Ask Learnda Bee…'}
              readOnly={voice.listening}
              maxLength={1000}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(input); } }}
              aria-label="Message Learnda Bee"
            />
            {voice.supported && (
              <button type="button" className={`bee-mic${voice.listening ? ' is-on' : ''}`} onClick={tapMic} disabled={busy} title={voice.listening ? 'Stop listening' : 'Talk to Learnda Bee'}>
                <FiMic aria-hidden="true" /><span className="sr-only">{voice.listening ? 'Stop listening' : 'Talk to Learnda Bee'}</span>
              </button>
            )}
            {busy || speaking ? (
              <button type="button" className="bee-send" onClick={stopAll} title="Stop">
                <FiSquare aria-hidden="true" /><span className="sr-only">Stop</span>
              </button>
            ) : (
              <button type="submit" className="bee-send" disabled={!input.trim()} title="Send">
                <FiSend aria-hidden="true" /><span className="sr-only">Send</span>
              </button>
            )}
          </form>
        </section>
      )}

      <button
        type="button"
        className={`bee-fab bee-fab--${mood}`}
        onClick={() => (open ? close() : setOpen(true))}
        aria-expanded={open}
        aria-label={open ? 'Close Learnda Bee' : 'Ask Learnda Bee for help'}
      >
        <BeeAvatar mood={mood} size={52} />
      </button>
    </div>
  );
}
