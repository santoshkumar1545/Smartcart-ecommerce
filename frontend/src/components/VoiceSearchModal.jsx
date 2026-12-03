import { AnimatePresence, motion } from 'framer-motion';
import { Loader2, Mic, MicOff, ShoppingBag, Volume2, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { useNavigate } from 'react-router-dom';
import api from '../api/client';
import { useAccessibility } from '../context/AccessibilityContext';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { formatINR, resolveImageUrl } from '../utils/format';

export default function VoiceSearchModal({ open, onClose }) {
  const navigate = useNavigate();
  const { speak, stopSpeaking } = useAccessibility();
  const { isAuthenticated } = useAuth();
  const { addToCart } = useCart();

  const [listening, setListening] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [manualInput, setManualInput] = useState('');
  const [speechSupported, setSpeechSupported] = useState(true);
  const [micError, setMicError] = useState('');
  const [searching, setSearching] = useState(false);
  const [result, setResult] = useState(null);

  const recognitionRef = useRef(null);

  const executeVoiceQuery = useCallback(
    async (spokenText) => {
      const cleaned = spokenText.trim();
      if (!cleaned) return;
      setSearching(true);
      try {
        const { data } = await api.post('/products/voice-search', {
          transcript: cleaned,
          limit: 8,
        });
        setResult(data);
        speak(data.spoken_summary, { interrupt: true, force: true });

        if (data.intent === 'navigate' && data.target_route) {
          setTimeout(() => {
            onClose();
            navigate(data.target_route);
          }, 900);
        }
      } catch (err) {
        const msg = err.response?.data?.detail || 'Voice search failed. Please try again.';
        toast.error(msg);
        speak(msg, { force: true });
      } finally {
        setSearching(false);
      }
    },
    [navigate, onClose, speak]
  );

  const stopListening = useCallback(() => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore stop errors
      }
      recognitionRef.current = null;
    }
    setListening(false);
  }, []);

  const startListening = useCallback(() => {
    setMicError('');
    setResult(null);
    const SpeechRecognition =
      window.SpeechRecognition || window.webkitSpeechRecognition;

    if (!SpeechRecognition) {
      setSpeechSupported(false);
      const msg =
        'Browser speech recognition is unavailable here. Type or use your device dictation in the search box below.';
      setMicError(msg);
      speak(msg, { force: true });
      return;
    }

    stopSpeaking();
    const recognition = new SpeechRecognition();
    recognition.lang = 'en-IN';
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;

    recognition.onstart = () => {
      setListening(true);
      setTranscript('');
    };

    let finalText = '';
    recognition.onresult = (event) => {
      let interim = '';
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const chunk = event.results[i][0].transcript;
        if (event.results[i].isFinal) {
          finalText += ` ${chunk}`;
        } else {
          interim += chunk;
        }
      }
      const combined = `${finalText} ${interim}`.trim();
      setTranscript(combined);
      setManualInput(combined);
    };

    recognition.onerror = (event) => {
      setListening(false);
      const errText =
        event.error === 'not-allowed'
          ? 'Microphone permission was denied. Please allow microphone access or type your query below.'
          : 'Could not hear speech clearly. Tap Start Listening to try again.';
      setMicError(errText);
      speak(errText, { force: true });
    };

    recognition.onend = () => {
      setListening(false);
      const spoken = finalText.trim();
      if (spoken) {
        executeVoiceQuery(spoken);
      }
    };

    recognitionRef.current = recognition;
    try {
      recognition.start();
      speak('Listening. Say a product name or voice command.', { force: true });
    } catch {
      setListening(false);
    }
  }, [executeVoiceQuery, speak, stopSpeaking]);

  useEffect(() => {
    if (open) {
      startListening();
    } else {
      stopListening();
    }
    return () => stopListening();
  }, [open, startListening, stopListening]);

  const handleClose = () => {
    stopListening();
    setResult(null);
    setTranscript('');
    onClose();
  };

  if (!open) return null;

  return (
    <AnimatePresence>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="voice-search-title"
        className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 p-4 backdrop-blur-sm"
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.96, y: 10 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.96, y: 10 }}
          className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-3xl border border-slate-200 bg-white p-6 shadow-elevated sm:p-8"
        >
          <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4">
            <div className="flex items-center gap-3">
              <div
                className={`flex h-12 w-12 items-center justify-center rounded-2xl ${
                  listening
                    ? 'animate-pulse bg-rose-100 text-rose-600'
                    : 'bg-brand-50 text-brand-700'
                }`}
              >
                {listening ? <Mic className="h-6 w-6" /> : <Volume2 className="h-6 w-6" />}
              </div>
              <div>
                <h2 id="voice-search-title" className="font-display text-xl font-bold text-ink sm:text-2xl">
                  Audio &amp; Voice Search
                </h2>
                <p className="text-xs text-slate-500">
                  Say &ldquo;wireless headphones under 25000&rdquo;, &ldquo;go to cart&rdquo;, or &ldquo;my orders&rdquo;.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleClose}
              aria-label="Close voice search dialog"
              className="rounded-full p-2 text-slate-400 hover:bg-slate-100 hover:text-ink"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* Microphone Control */}
          <div className="mt-6 flex flex-col items-center rounded-2xl border border-slate-200 bg-slate-50/70 p-6 text-center">
            <button
              type="button"
              onClick={listening ? stopListening : startListening}
              aria-label={listening ? 'Stop listening' : 'Start voice listening'}
              className={`flex h-20 w-20 items-center justify-center rounded-full shadow-md transition ${
                listening
                  ? 'bg-rose-600 text-white ring-8 ring-rose-200'
                  : 'bg-brand-900 text-white hover:bg-brand-700'
              }`}
            >
              {listening ? <MicOff className="h-8 w-8" /> : <Mic className="h-8 w-8" />}
            </button>
            <p className="mt-3 text-sm font-bold text-ink">
              {listening ? 'Listening... Tap to stop' : 'Tap microphone to speak'}
            </p>
            {transcript && (
              <p className="mt-2 rounded-xl bg-white px-4 py-2 text-sm font-medium text-brand-900 shadow-sm">
                &ldquo;{transcript}&rdquo;
              </p>
            )}
            {micError && <p className="mt-2 text-xs text-rose-600">{micError}</p>}
          </div>

          {/* Accessible keyboard / fallback query form */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              executeVoiceQuery(manualInput);
            }}
            className="mt-4 flex gap-2"
          >
            <input
              type="text"
              value={manualInput}
              onChange={(e) => setManualInput(e.target.value)}
              aria-label="Spoken or typed voice command"
              placeholder={
                speechSupported
                  ? 'Transcript appears here (or type a voice command)...'
                  : 'Type voice query or command (e.g. headphones under 15000)'
              }
              className="flex-1 rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
            />
            <button
              type="submit"
              disabled={searching}
              className="rounded-xl bg-brand-900 px-5 py-2.5 text-xs font-bold text-white hover:bg-brand-700"
            >
              Search
            </button>
          </form>

          {searching && (
            <div className="mt-6 flex items-center justify-center gap-2 text-sm font-semibold text-brand-700">
              <Loader2 className="h-4 w-4 animate-spin" />
              Searching SmartCart catalog...
            </div>
          )}

          {result && !searching && (
            <div className="mt-6 space-y-4">
              <div className="flex items-start justify-between gap-3 rounded-2xl border border-brand-200 bg-brand-50 p-4 text-sm text-brand-900">
                <p className="font-medium">{result.spoken_summary}</p>
                <button
                  type="button"
                  onClick={() => speak(result.spoken_summary, { force: true })}
                  aria-label="Repeat spoken summary"
                  className="shrink-0 rounded-lg bg-white p-2 text-brand-800 shadow-sm"
                >
                  <Volume2 className="h-4 w-4" />
                </button>
              </div>

              {result.results?.length > 0 && (
                <>
                  <div className="grid gap-3 sm:grid-cols-2">
                    {result.results.map((prod) => (
                      <div
                        key={prod.id}
                        className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-3"
                      >
                        <img
                          src={resolveImageUrl(prod.primary_image)}
                          alt={prod.name}
                          className="h-14 w-14 rounded-xl object-cover bg-slate-100"
                        />
                        <div className="min-w-0 flex-1">
                          <button
                            type="button"
                            onClick={() => {
                              handleClose();
                              navigate(`/products/${prod.id}`);
                            }}
                            aria-label={`Open ${prod.name}, price ${Math.round(prod.effective_price)} rupees`}
                            className="block w-full truncate text-left text-xs font-bold text-ink hover:text-brand-700"
                          >
                            {prod.name}
                          </button>
                          <p className="font-mono text-xs font-bold text-brand-700">
                            {formatINR(prod.effective_price)}
                          </p>
                          <button
                            type="button"
                            onClick={async () => {
                              if (!isAuthenticated) {
                                handleClose();
                                navigate('/auth');
                                return;
                              }
                              await addToCart(prod.id, 1);
                            }}
                            aria-label={`Add ${prod.name} to cart`}
                            className="mt-1 inline-flex items-center gap-1 rounded-lg bg-ink px-2.5 py-1 text-[11px] font-semibold text-white"
                          >
                            <ShoppingBag className="h-3 w-3" />
                            Add to Cart
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      handleClose();
                      navigate(result.target_route);
                    }}
                    className="w-full rounded-xl border border-slate-200 py-2.5 text-xs font-bold text-ink hover:bg-slate-50"
                  >
                    View All Results in Catalog
                  </button>
                </>
              )}
            </div>
          )}
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
