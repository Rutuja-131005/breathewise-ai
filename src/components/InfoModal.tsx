import { useEffect } from 'react';
import { Check, X } from 'lucide-react';
import type { DocArticle } from '../data/breathewiseData';

interface InfoModalProps {
  article: DocArticle | null;
  onClose: () => void;
}

export function InfoModal({ article, onClose }: InfoModalProps) {
  useEffect(() => {
    if (!article) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [article, onClose]);

  if (!article) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-on-surface/50 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="doc-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-2xl border border-outline-variant/60 bg-surface-container-lowest p-6 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-secondary">
              {article.kicker}
            </p>
            <h2 id="doc-modal-title" className="mt-1 text-lg font-bold text-on-surface">
              {article.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close documentation dialog"
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-outline-variant/60 text-on-surface hover:bg-surface-container cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <p className="mt-3 text-sm leading-relaxed text-on-surface-variant">{article.summary}</p>

        <ul className="mt-4 space-y-2.5 border-t border-outline-variant/40 pt-4">
          {article.points.map((point) => (
            <li key={point} className="flex items-start gap-2.5 text-sm text-on-surface">
              <Check className="mt-0.5 h-4 w-4 shrink-0 text-secondary" aria-hidden="true" />
              <span>{point}</span>
            </li>
          ))}
        </ul>

        <div className="mt-6 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-surface-container px-4 py-2 text-xs font-semibold text-on-surface hover:bg-surface-container-high cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
