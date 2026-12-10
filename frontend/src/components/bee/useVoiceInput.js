// Talk to the Bee: speech-to-text through the browser's own recogniser
// (Chrome and Android, which most Learnda learners use). Where it is missing
// the mic button is simply hidden and typing still works.
import { useCallback, useEffect, useRef, useState } from 'react';

const Recognition = typeof window !== 'undefined'
  ? window.SpeechRecognition || window.webkitSpeechRecognition
  : null;

export const canListen = () => Boolean(Recognition);

export function useVoiceInput({ onFinal }) {
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState('');
  const [error, setError] = useState('');
  const recognitionRef = useRef(null);
  const onFinalRef = useRef(onFinal);
  onFinalRef.current = onFinal;

  useEffect(() => () => recognitionRef.current?.abort(), []);

  const start = useCallback(() => {
    if (!Recognition || recognitionRef.current) return;
    setError('');
    setInterim('');
    const recognition = new Recognition();
    recognition.lang = 'en-GH';
    recognition.interimResults = true;
    recognition.continuous = false;
    recognition.maxAlternatives = 1;

    let finalText = '';
    recognition.onresult = (event) => {
      let live = '';
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const piece = event.results[i][0].transcript;
        if (event.results[i].isFinal) finalText += piece;
        else live += piece;
      }
      setInterim((finalText + live).trim());
    };
    recognition.onerror = (event) => {
      if (event.error === 'language-not-supported' && recognition.lang !== 'en-GB') {
        // Some devices lack Ghanaian English; British English is close.
        recognition.lang = 'en-GB';
        return;
      }
      if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
        setError('Allow the microphone to talk to Learnda Bee.');
      } else if (event.error === 'no-speech') {
        setError("I didn't hear anything. Tap the mic and try again.");
      } else if (event.error !== 'aborted') {
        setError('The mic stopped. You can type instead.');
      }
    };
    recognition.onend = () => {
      recognitionRef.current = null;
      setListening(false);
      setInterim('');
      const text = finalText.trim();
      if (text) onFinalRef.current?.(text);
    };
    recognitionRef.current = recognition;
    setListening(true);
    try { recognition.start(); } catch (_) { recognitionRef.current = null; setListening(false); }
  }, []);

  const stop = useCallback(() => { recognitionRef.current?.stop(); }, []);

  return { listening, interim, error, start, stop, supported: Boolean(Recognition) };
}
