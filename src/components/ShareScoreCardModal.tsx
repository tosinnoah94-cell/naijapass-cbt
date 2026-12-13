import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Loader2,
  Share2,
  X,
} from 'lucide-react';
import {
  buildWhatsAppShareText,
  dataUrlToPngFile,
  renderScoreCardToDataUrl,
  type ScoreCardData,
} from '../utils/scoreCardCanvas';

interface ShareScoreCardModalProps {
  isOpen: boolean;
  onClose: () => void;
  data: ScoreCardData | null;
}

export default function ShareScoreCardModal({
  isOpen,
  onClose,
  data,
}: ShareScoreCardModalProps) {
  const [imageDataUrl, setImageDataUrl] = useState<string | null>(null);
  const [renderError, setRenderError] = useState<string | null>(null);
  const [sharing, setSharing] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen || !data) {
      setImageDataUrl(null);
      setRenderError(null);
      setStatusMessage(null);
      return;
    }

    try {
      const url = renderScoreCardToDataUrl(data);
      setImageDataUrl(url);
      setRenderError(null);
    } catch {
      setRenderError('Could not render score card preview on this browser.');
    }
  }, [isOpen, data]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const shareText = useMemo(
    () => (data ? buildWhatsAppShareText(data) : ''),
    [data]
  );

  const whatsappUrl = useMemo(
    () => `https://wa.me/?text=${encodeURIComponent(shareText)}`,
    [shareText]
  );

  const fileName = useMemo(() => {
    if (!data) return 'naijapass-score-card.png';
    if (data.variant === 'leaderboard') {
      return `naijapass-rank-${data.rank}.png`;
    }
    return data.isUtmeMock
      ? `naijapass-utme-${data.utmeAggregate ?? data.percentage}.png`
      : `naijapass-score-${data.percentage}pct.png`;
  }, [data]);

  const supportsNativeFileShare = useMemo(() => {
    return (
      typeof navigator !== 'undefined' &&
      typeof navigator.share === 'function' &&
      typeof navigator.canShare === 'function'
    );
  }, []);

  if (!isOpen || !data) return null;

  const handleDownloadPng = () => {
    if (!imageDataUrl) return;
    const link = document.createElement('a');
    link.href = imageDataUrl;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    setStatusMessage('Score card PNG downloaded — ready for WhatsApp Status!');
    window.setTimeout(() => setStatusMessage(null), 3500);
  };

  const handleNativeShare = async () => {
    if (!imageDataUrl || sharing) return;
    setSharing(true);
    setStatusMessage(null);

    try {
      const pngFile = await dataUrlToPngFile(imageDataUrl, fileName);
      if (
        typeof navigator !== 'undefined' &&
        typeof navigator.canShare === 'function' &&
        navigator.canShare({ files: [pngFile] })
      ) {
        await navigator.share({
          title: 'My NaijaPass CBT Score Card',
          text: shareText,
          files: [pngFile],
        });
        setStatusMessage('Shared successfully!');
      } else if (
        typeof navigator !== 'undefined' &&
        typeof navigator.share === 'function'
      ) {
        await navigator.share({
          title: 'My NaijaPass CBT Score Card',
          text: shareText,
        });
        setStatusMessage('Shared successfully!');
      } else {
        // Trigger clean anchor navigation to WhatsApp text share fallback
        const anchor = document.createElement('a');
        anchor.href = whatsappUrl;
        anchor.target = '_blank';
        anchor.rel = 'noopener noreferrer';
        document.body.appendChild(anchor);
        anchor.click();
        document.body.removeChild(anchor);
      }
    } catch (err) {
      // Ignore user cancellation (AbortError); otherwise guide to download/WhatsApp link
      if (err instanceof Error && err.name !== 'AbortError') {
        setStatusMessage(
          'Use "Download Image (PNG)" to post straight to WhatsApp Status.'
        );
      }
    } finally {
      setSharing(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/70 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="share-score-card-title"
    >
      <div
        className="fixed inset-0"
        onClick={onClose}
        aria-hidden="true"
      />

      <div className="animate-modal-in relative z-10 w-full max-w-lg max-h-[92vh] bg-white rounded-3xl border border-slate-200 shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 bg-brand-navy text-white flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-brand-green/20 text-brand-green flex items-center justify-center shrink-0">
              <Share2 className="w-4 h-4" />
            </div>
            <div>
              <h2
                id="share-score-card-title"
                className="text-base font-extrabold leading-tight"
              >
                Share Your Score Card
              </h2>
              <p className="text-[11px] text-slate-300">
                Branded PNG sized for WhatsApp chats &amp; Status
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close share score card modal"
            className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Preview Area */}
        <div className="p-5 sm:p-6 overflow-y-auto flex-1 bg-slate-50 flex flex-col items-center gap-4">
          {renderError ? (
            <div className="p-6 text-center text-sm font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded-2xl w-full">
              {renderError}
            </div>
          ) : imageDataUrl ? (
            <div className="w-full max-w-[340px] rounded-2xl overflow-hidden shadow-lg border border-slate-200 bg-brand-navy">
              <img
                src={imageDataUrl}
                alt="NaijaPass CBT shareable score card preview"
                className="w-full h-auto block"
              />
            </div>
          ) : (
            <div className="py-16 flex flex-col items-center gap-2 text-slate-500 text-xs font-semibold">
              <Loader2 className="w-6 h-6 animate-spin text-brand-navy" />
              <span>Generating score card...</span>
            </div>
          )}

          {statusMessage && (
            <div
              role="status"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-brand-green/15 border border-brand-green/30 text-brand-navy text-xs font-bold"
            >
              <CheckCircle2 className="w-4 h-4 text-brand-green shrink-0" />
              <span>{statusMessage}</span>
            </div>
          )}
        </div>

        {/* Actions Footer */}
        <div className="p-4 sm:p-5 bg-white border-t border-slate-200 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 shrink-0">
          {supportsNativeFileShare ? (
            <button
              type="button"
              disabled={!imageDataUrl || sharing}
              onClick={handleNativeShare}
              className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-brand-green hover:bg-brand-greenDark disabled:opacity-60 text-white text-xs sm:text-sm font-extrabold transition-colors"
            >
              {sharing ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Share2 className="w-4 h-4" />
              )}
              <span>Share to WhatsApp / Device</span>
            </button>
          ) : (
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-brand-green hover:bg-brand-greenDark text-white text-xs sm:text-sm font-extrabold transition-colors text-center"
            >
              <Share2 className="w-4 h-4" />
              <span>Share to WhatsApp</span>
            </a>
          )}

          <button
            type="button"
            disabled={!imageDataUrl}
            onClick={handleDownloadPng}
            className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-brand-navy hover:bg-slate-800 disabled:opacity-60 text-white text-xs sm:text-sm font-extrabold transition-colors"
          >
            <Download className="w-4 h-4" />
            <span>Download Image (PNG)</span>
          </button>
        </div>
      </div>
    </div>
  );
}
