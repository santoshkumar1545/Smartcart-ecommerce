import { AnimatePresence, motion } from 'framer-motion';
import {
  Camera,
  Check,
  Loader2,
  RefreshCw,
  Scale,
  ShoppingBag,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { useNavigate } from 'react-router-dom';
import api from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { useCompare } from '../context/CompareContext';
import { formatINR, resolveImageUrl } from '../utils/format';

export default function VisualSearchModal({ open, onClose, compareMode = false }) {
  const navigate = useNavigate();
  const { isAuthenticated } = useAuth();
  const { addToCart } = useCart();
  const { compareIds, toggleCompare, addManyToCompare } = useCompare();

  const [mode, setMode] = useState('camera'); // 'camera' | 'upload'
  const [cameraError, setCameraError] = useState('');
  const [cameraActive, setCameraActive] = useState(false);
  const [previewUrl, setPreviewUrl] = useState('');
  const [selectedFile, setSelectedFile] = useState(null);
  const [hint, setHint] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchResult, setSearchResult] = useState(null);

  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  }, []);

  const startCamera = useCallback(async () => {
    setCameraError('');
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError('Live camera is not supported in this browser. Please upload a photo instead.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setCameraActive(true);
    } catch {
      setCameraError('Camera permission denied or no camera detected. You can upload a photo below.');
      setCameraActive(false);
    }
  }, []);

  useEffect(() => {
    if (!open) {
      stopCamera();
      return;
    }
    if (mode === 'camera' && !previewUrl) {
      startCamera();
    } else {
      stopCamera();
    }
    return () => stopCamera();
  }, [open, mode, previewUrl, startCamera, stopCamera]);

  const runVisualSearch = async (fileOrBlob, hintText = hint) => {
    setSearching(true);
    try {
      const formData = new FormData();
      formData.append('file', fileOrBlob, fileOrBlob.name || 'camera-capture.jpg');
      if (hintText.trim()) {
        formData.append('hint', hintText.trim());
      }
      const { data } = await api.post('/products/visual-search', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setSearchResult(data);
    } catch (err) {
      toast.error(err.response?.data?.detail || 'Visual search failed');
    } finally {
      setSearching(false);
    }
  };

  const handleCapturePhoto = () => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas) return;
    const width = video.videoWidth || 640;
    const height = video.videoHeight || 480;
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(video, 0, 0, width, height);

    canvas.toBlob(
      async (blob) => {
        if (!blob) return;
        const url = URL.createObjectURL(blob);
        setPreviewUrl(url);
        setSelectedFile(blob);
        stopCamera();
        await runVisualSearch(blob);
      },
      'image/jpeg',
      0.9
    );
  };

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    setSelectedFile(file);
    await runVisualSearch(file);
  };

  const handleReset = () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl('');
    setSelectedFile(null);
    setSearchResult(null);
    if (mode === 'camera') {
      startCamera();
    }
  };

  const handleClose = () => {
    stopCamera();
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl('');
    setSelectedFile(null);
    setSearchResult(null);
    setHint('');
    onClose();
  };

  if (!open) return null;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/65 p-4 backdrop-blur-sm">
        <motion.div
          initial={{ opacity: 0, scale: 0.96, y: 10 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.96, y: 10 }}
          className="relative max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-3xl border border-slate-200 bg-white p-6 shadow-elevated sm:p-8"
        >
          {/* Header */}
          <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-brand-50 text-brand-700">
                <Camera className="h-5 w-5" />
              </div>
              <div>
                <h2 className="font-display text-xl font-bold text-ink sm:text-2xl">
                  Visual Product Search
                </h2>
                <p className="text-xs text-slate-500">
                  Capture with your camera or upload a photo to find matching SmartCart products.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleClose}
              aria-label="Close visual search"
              className="rounded-full p-2 text-slate-400 hover:bg-slate-100 hover:text-ink"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* Mode Tabs */}
          <div className="mt-5 flex gap-2 rounded-2xl bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => {
                handleReset();
                setMode('camera');
              }}
              className={`flex flex-1 items-center justify-center gap-2 rounded-xl py-2.5 text-xs font-bold transition ${
                mode === 'camera' ? 'bg-white text-ink shadow-sm' : 'text-slate-600'
              }`}
            >
              <Camera className="h-4 w-4" />
              Live Camera
            </button>
            <button
              type="button"
              onClick={() => {
                stopCamera();
                setMode('upload');
              }}
              className={`flex flex-1 items-center justify-center gap-2 rounded-xl py-2.5 text-xs font-bold transition ${
                mode === 'upload' ? 'bg-white text-ink shadow-sm' : 'text-slate-600'
              }`}
            >
              <Upload className="h-4 w-4" />
              Upload Photo
            </button>
          </div>

          {/* Optional Hint */}
          <div className="mt-4 flex gap-2">
            <input
              type="text"
              value={hint}
              onChange={(e) => setHint(e.target.value)}
              placeholder="Optional hint (e.g. wireless headphones, sneakers, coffee kettle)"
              className="flex-1 rounded-xl border border-slate-200 px-3.5 py-2 text-xs text-ink focus:border-brand-600 focus:outline-none"
            />
            {selectedFile && (
              <button
                type="button"
                disabled={searching}
                onClick={() => runVisualSearch(selectedFile)}
                className="rounded-xl bg-ink px-4 py-2 text-xs font-semibold text-white hover:bg-brand-900"
              >
                Re-scan
              </button>
            )}
          </div>

          {/* Camera / Upload Area */}
          <div className="mt-5">
            {previewUrl ? (
              <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-slate-950">
                <img
                  src={previewUrl}
                  alt="Visual query"
                  className="mx-auto max-h-64 w-full object-contain"
                />
                <button
                  type="button"
                  onClick={handleReset}
                  className="absolute right-3 top-3 inline-flex items-center gap-1.5 rounded-full bg-white/95 px-3 py-1.5 text-xs font-bold text-ink shadow-sm hover:bg-white"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Try Another
                </button>
              </div>
            ) : mode === 'camera' ? (
              <div className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-950 text-center">
                {cameraError ? (
                  <div className="p-8 text-white">
                    <Camera className="mx-auto h-10 w-10 text-slate-400" />
                    <p className="mt-3 text-sm text-slate-300">{cameraError}</p>
                    <button
                      type="button"
                      onClick={() => setMode('upload')}
                      className="mt-4 rounded-full bg-brand-600 px-5 py-2 text-xs font-bold text-white"
                    >
                      Switch to Upload Photo
                    </button>
                  </div>
                ) : (
                  <div className="relative">
                    <video
                      ref={videoRef}
                      playsInline
                      muted
                      className="mx-auto max-h-72 w-full object-cover"
                    />
                    <div className="flex justify-center bg-slate-900/90 py-3">
                      <button
                        type="button"
                        disabled={!cameraActive || searching}
                        onClick={handleCapturePhoto}
                        className="inline-flex items-center gap-2 rounded-full bg-brand-500 px-6 py-2.5 text-xs font-bold text-white shadow-md transition hover:bg-brand-600 disabled:opacity-50"
                      >
                        <Camera className="h-4 w-4" />
                        Capture &amp; Find Products
                      </button>
                    </div>
                  </div>
                )}
                <canvas ref={canvasRef} className="hidden" />
              </div>
            ) : (
              <label className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50/70 px-6 py-10 text-center transition hover:border-brand-500 hover:bg-brand-50/30">
                <Upload className="h-9 w-9 text-brand-600" />
                <p className="mt-3 text-sm font-semibold text-ink">
                  Click to choose a product photo or take a picture
                </p>
                <p className="mt-1 text-xs text-slate-500">Supports JPG, PNG, and WebP up to 8 MB</p>
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </label>
            )}
          </div>

          {/* Loading State */}
          {searching && (
            <div className="mt-6 flex items-center justify-center gap-2.5 py-6 text-sm font-semibold text-brand-800">
              <Loader2 className="h-5 w-5 animate-spin" />
              Analyzing visual colors, contrast, and matching catalog items...
            </div>
          )}

          {/* Results */}
          {searchResult && !searching && (
            <div className="mt-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-4">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="inline-flex items-center gap-1 text-xs font-bold text-brand-800">
                    <Sparkles className="h-3.5 w-3.5" />
                    Detected:
                  </span>
                  {[...(searchResult.detected_colors || []), ...(searchResult.visual_attributes || [])].map(
                    (tag) => (
                      <span
                        key={tag}
                        className="rounded-full bg-brand-50 px-2.5 py-0.5 text-[11px] font-semibold text-brand-800"
                      >
                        {tag}
                      </span>
                    )
                  )}
                </div>
                <span className="text-xs font-medium text-slate-500">
                  {searchResult.results?.length || 0} matches found
                </span>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                {(searchResult.results || []).map((prod) => {
                  const inCompare = compareIds.includes(prod.id);
                  return (
                    <div
                      key={prod.id}
                      className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm transition hover:border-brand-500"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          handleClose();
                          navigate(`/products/${prod.id}`);
                        }}
                        className="h-16 w-16 shrink-0 overflow-hidden rounded-xl bg-slate-100"
                      >
                        <img
                          src={resolveImageUrl(prod.primary_image)}
                          alt={prod.name}
                          className="h-full w-full object-cover"
                        />
                      </button>
                      <div className="min-w-0 flex-1">
                        <button
                          type="button"
                          onClick={() => {
                            handleClose();
                            navigate(`/products/${prod.id}`);
                          }}
                          className="block w-full truncate text-left text-xs font-bold text-ink hover:text-brand-700"
                        >
                          {prod.name}
                        </button>
                        <p className="text-[11px] text-brand-700 font-medium">
                          {prod.recommendation_reason}
                        </p>
                        <div className="mt-1.5 flex items-center justify-between gap-1.5">
                          <span className="font-mono text-xs font-bold text-ink">
                            {formatINR(prod.effective_price)}
                          </span>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => toggleCompare(prod.id, prod.name)}
                              aria-label={inCompare ? `Remove ${prod.name} from compare` : `Add ${prod.name} to compare`}
                              className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-semibold transition ${
                                inCompare
                                  ? 'border-brand-600 bg-brand-600 text-white'
                                  : 'border-slate-200 bg-white text-slate-700 hover:border-brand-500'
                              }`}
                            >
                              {inCompare ? <Check className="h-3 w-3" /> : <Scale className="h-3 w-3" />}
                              {inCompare ? 'Added' : 'Compare'}
                            </button>
                            {!compareMode && (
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
                                className="inline-flex items-center gap-1 rounded-lg bg-ink px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-brand-900"
                              >
                                <ShoppingBag className="h-3 w-3" />
                                Add
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {(searchResult.results?.length || 0) >= 2 && (
                <button
                  type="button"
                  onClick={() => {
                    addManyToCompare(searchResult.results.slice(0, 3).map((p) => p.id));
                    handleClose();
                    navigate('/compare');
                  }}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-brand-900 py-3 text-xs font-bold text-white shadow-sm hover:bg-brand-700"
                >
                  <Scale className="h-4 w-4" />
                  Compare Top {Math.min(3, searchResult.results.length)} Matches Side by Side
                </button>
              )}
            </div>
          )}
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
