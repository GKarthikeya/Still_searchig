import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Product, ProductRatingSummary, Review, User } from '../types';
import { dataService } from '../services/dataService';
import { compressReviewPhoto, MAX_REVIEW_PHOTOS } from '../utils/imageCompression';

const RATING_LABELS: Record<number, string> = {
  1: 'Poor',
  2: 'Fair',
  3: 'Good',
  4: 'Very good',
  5: 'Excellent',
};

const StarPath =
  'M10.788 3.21c.448-1.077 1.976-1.077 2.424 0l2.082 5.007 5.404.433c1.164.093 1.636 1.545.749 2.305l-4.117 3.527 1.257 5.273c.271 1.136-.964 2.033-1.96 1.425L12 18.354 7.373 21.18c-.996.608-2.231-.29-1.96-1.425l1.257-5.273-4.117-3.527c-.887-.76-.415-2.212.749-2.305l5.404-.433 2.082-5.005Z';

function formatReviewDate(iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return '';
  return parsed.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

function extractReadableError(err: unknown, fallback: string): string {
  if (err instanceof Error && err.message) {
    if (err.message.includes('permission-denied') || err.message.includes('Missing or insufficient permissions')) {
      return 'Permission denied while saving review. Make sure your email is verified and the updated Firestore security rules are deployed.';
    }
    if (!err.message.trim().startsWith('{')) {
      return err.message;
    }
  }
  return fallback;
}

// --- Real Star Rating Display (Zero fake ratings) ---
export const RealStarRating: React.FC<{
  rating: number;
  count?: number;
  size?: 'sm' | 'md' | 'lg';
  showEmptyLabel?: boolean;
  showCount?: boolean;
  showValue?: boolean;
  onClick?: () => void;
}> = ({ rating, count = 0, size = 'sm', showEmptyLabel = true, showCount = true, showValue = true, onClick }) => {
  const baseId = useId();
  const iconClass = size === 'lg' ? 'w-5 h-5' : size === 'md' ? 'w-4 h-4' : 'w-3.5 h-3.5';

  if (count <= 0) {
    return null;
  }

  const clamped = Math.max(0, Math.min(5, rating));
  const content = (
    <>
      <div className="flex items-center gap-0.5" aria-label={`${clamped.toFixed(1)} out of 5 stars`}>
        {[1, 2, 3, 4, 5].map((star) => {
          const fillPercent = Math.max(0, Math.min(100, (clamped - (star - 1)) * 100));
          const gradId = `${baseId}-star-${star}`;
          return (
            <svg key={star} viewBox="0 0 24 24" className={`${iconClass} shrink-0`} aria-hidden="true">
              <defs>
                <linearGradient id={gradId} x1="0" x2="1" y1="0" y2="0">
                  <stop offset={`${fillPercent}%`} stopColor="#f59e0b" />
                  <stop offset={`${fillPercent}%`} stopColor="#e2e8f0" />
                </linearGradient>
              </defs>
              <path fill={`url(#${gradId})`} fillRule="evenodd" d={StarPath} clipRule="evenodd" />
            </svg>
          );
        })}
      </div>
      {showValue && (
        <span className={`font-semibold text-slate-700 ${size === 'lg' ? 'text-sm' : 'text-xs'}`}>
          {clamped.toFixed(1)}
        </span>
      )}
      {showCount && (
        <span className={`text-slate-400 ${size === 'lg' ? 'text-sm' : 'text-xs'}`}>
          ({count})
        </span>
      )}
    </>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className="flex items-center gap-1.5 hover:opacity-80 transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded"
      >
        {content}
      </button>
    );
  }

  return <div className="flex items-center gap-1.5 mb-1 min-h-[16px]">{content}</div>;
};

// --- Interactive Star Picker ---
const StarPicker: React.FC<{
  value: number;
  onChange: (rating: number) => void;
}> = ({ value, onChange }) => {
  const [hover, setHover] = useState(0);
  const display = hover || value;

  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="flex items-center gap-1" onMouseLeave={() => setHover(0)}>
        {[1, 2, 3, 4, 5].map((star) => (
          <button
            key={star}
            type="button"
            onClick={() => onChange(star)}
            onMouseEnter={() => setHover(star)}
            aria-label={`Rate ${star} star${star === 1 ? '' : 's'}`}
            className="p-1 rounded-md transition-transform hover:scale-110 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
          >
            <svg
              viewBox="0 0 24 24"
              fill={star <= display ? '#f59e0b' : '#e2e8f0'}
              className="w-8 h-8 transition-colors"
            >
              <path fillRule="evenodd" d={StarPath} clipRule="evenodd" />
            </svg>
          </button>
        ))}
      </div>
      {display > 0 && (
        <span className="text-sm font-semibold text-amber-700">
          {display}.0 · {RATING_LABELS[display]}
        </span>
      )}
    </div>
  );
};

// --- Photo Gallery Entry for Lightbox ---
interface GalleryPhotoEntry {
  url: string;
  review: Review;
}

const ReviewPhotoLightbox: React.FC<{
  entries: GalleryPhotoEntry[];
  activeIndex: number;
  onChangeIndex: (index: number) => void;
  onClose: () => void;
}> = ({ entries, activeIndex, onChangeIndex, onClose }) => {
  const entry = entries[activeIndex];

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight' && entries.length > 1) {
        onChangeIndex((activeIndex + 1) % entries.length);
      }
      if (e.key === 'ArrowLeft' && entries.length > 1) {
        onChangeIndex((activeIndex - 1 + entries.length) % entries.length);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeIndex, entries.length, onChangeIndex, onClose]);

  if (!entry) return null;

  return (
    <div
      className="fixed inset-0 z-[120] bg-slate-950/90 backdrop-blur-md flex items-center justify-center p-3 sm:p-6 animate-fade-in"
      onClick={onClose}
    >
      <button
        type="button"
        onClick={onClose}
        aria-label="Close photo viewer"
        className="absolute top-4 right-4 z-10 p-2 rounded-full bg-white/10 hover:bg-white/20 text-white transition"
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} className="w-6 h-6">
          <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
        </svg>
      </button>

      <div
        className="w-full max-w-5xl bg-white rounded-2xl overflow-hidden shadow-2xl grid md:grid-cols-12 max-h-[90vh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="md:col-span-8 bg-slate-950 relative flex items-center justify-center min-h-[260px] max-h-[55vh] md:max-h-[82vh]">
          <img
            src={entry.url}
            alt={entry.review.title}
            className="max-w-full max-h-full object-contain"
          />
          {entries.length > 1 && (
            <>
              <button
                type="button"
                aria-label="Previous photo"
                onClick={() => onChangeIndex((activeIndex - 1 + entries.length) % entries.length)}
                className="absolute left-3 top-1/2 -translate-y-1/2 p-2.5 rounded-full bg-white/15 hover:bg-white/30 text-white transition"
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} className="w-5 h-5">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 19.5L8.25 12l7.5-7.5" />
                </svg>
              </button>
              <button
                type="button"
                aria-label="Next photo"
                onClick={() => onChangeIndex((activeIndex + 1) % entries.length)}
                className="absolute right-3 top-1/2 -translate-y-1/2 p-2.5 rounded-full bg-white/15 hover:bg-white/30 text-white transition"
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} className="w-5 h-5">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M8.25 4.5l7.5 7.5-7.5 7.5" />
                </svg>
              </button>
              <div className="absolute bottom-3 left-1/2 -translate-x-1/2 bg-black/60 text-white text-xs font-medium px-3 py-1 rounded-full">
                {activeIndex + 1} / {entries.length}
              </div>
            </>
          )}
        </div>

        <div className="md:col-span-4 p-5 sm:p-6 overflow-y-auto space-y-3 bg-white">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-full bg-slate-900 text-white text-xs font-bold flex items-center justify-center shrink-0">
              {entry.review.userName.charAt(0).toUpperCase()}
            </div>
            <div className="min-w-0">
              <div className="text-sm font-bold text-slate-900 truncate">{entry.review.userName}</div>
              {entry.review.verifiedPurchase && (
                <div className="text-[11px] font-semibold text-emerald-700 flex items-center gap-1">
                  <svg viewBox="0 0 20 20" fill="currentColor" className="w-3.5 h-3.5">
                    <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.857-9.809a.75.75 0 00-1.214-.882l-3.483 4.79-1.88-1.88a.75.75 0 10-1.06 1.061l2.5 2.5a.75.75 0 001.137-.089l4-5.5z" clipRule="evenodd" />
                  </svg>
                  Verified Purchase
                </div>
              )}
            </div>
          </div>

          <RealStarRating rating={entry.review.rating} count={1} size="md" showEmptyLabel={false} showCount={false} showValue={false} />
          <h4 className="font-bold text-slate-900 text-base leading-snug">{entry.review.title}</h4>
          <p className="text-xs text-slate-400">Reviewed on {formatReviewDate(entry.review.date)}</p>
          <p className="text-sm text-slate-700 whitespace-pre-line leading-relaxed pt-1 border-t border-slate-100">
            {entry.review.comment}
          </p>
        </div>
      </div>
    </div>
  );
};

// --- Amazon-Style Review Composer Modal ---
export const ReviewComposerModal: React.FC<{
  isOpen: boolean;
  product: { id: string; name: string; image?: string };
  orderId: string;
  user: User;
  existingReview?: Review | null;
  onClose: () => void;
  onSaved: (review: Review) => void;
}> = ({ isOpen, product, orderId, user, existingReview, onClose, onSaved }) => {
  const [rating, setRating] = useState(5);
  const [title, setTitle] = useState('');
  const [comment, setComment] = useState('');
  const [photos, setPhotos] = useState<string[]>([]);
  const [processingPhotos, setProcessingPhotos] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    if (existingReview) {
      setRating(existingReview.rating);
      setTitle(existingReview.title);
      setComment(existingReview.comment);
      setPhotos((existingReview.photos || []).map((p) => p.dataUrl));
    } else {
      setRating(0);
      setTitle('');
      setComment('');
      setPhotos([]);
    }
    setError(null);
    setProcessingPhotos(false);
    setSubmitting(false);
  }, [isOpen, existingReview]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, submitting, onClose]);

  if (!isOpen) return null;

  const handlePhotoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;

    const remaining = MAX_REVIEW_PHOTOS - photos.length;
    if (remaining <= 0) {
      setError(`You can attach up to ${MAX_REVIEW_PHOTOS} photos per review.`);
      return;
    }

    const toProcess = files.slice(0, remaining);
    setProcessingPhotos(true);
    setError(null);
    try {
      const compressed: string[] = [];
      for (const file of toProcess) {
        const dataUrl = await compressReviewPhoto(file);
        compressed.push(dataUrl);
      }
      setPhotos((prev) => [...prev, ...compressed].slice(0, MAX_REVIEW_PHOTOS));
      if (files.length > remaining) {
        setError(`Only the first ${remaining} photo${remaining === 1 ? '' : 's'} were added (max ${MAX_REVIEW_PHOTOS} photos).`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not process one of the selected photos.');
    } finally {
      setProcessingPhotos(false);
    }
  };

  const removePhoto = (index: number) => {
    setPhotos((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (rating < 1 || rating > 5) {
      setError('Please select a star rating.');
      return;
    }
    if (!title.trim()) {
      setError('Please add a headline for your review.');
      return;
    }
    if (comment.trim().length < 5) {
      setError('Please write a short description of your experience (at least 5 characters).');
      return;
    }

    setSubmitting(true);
    try {
      const saved = await dataService.saveReview({
        productId: product.id,
        orderId,
        user,
        rating,
        title: title.trim(),
        comment: comment.trim(),
        photoDataUrls: photos,
        existingReview,
      });
      onSaved(saved);
      onClose();
    } catch (err) {
      console.error('Failed to save review:', err);
      setError(extractReadableError(err, 'Could not submit your review. Please try again.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[110] bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6 animate-fade-in"
      onClick={() => !submitting && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="review-modal-title"
        className="w-full max-w-2xl bg-white rounded-2xl shadow-2xl border border-slate-200 max-h-[92vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 sm:px-6 py-4 border-b border-slate-100 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            {product.image && (
              <img
                src={product.image}
                alt={product.name}
                referrerPolicy="no-referrer"
                className="w-11 h-11 rounded-lg object-cover border border-slate-200 bg-slate-50 shrink-0"
              />
            )}
            <div className="min-w-0">
              <h2 id="review-modal-title" className="text-lg font-bold text-slate-900 leading-tight">
                {existingReview ? 'Edit Your Review' : 'Create Review'}
              </h2>
              <p className="text-xs text-slate-500 truncate mt-0.5">{product.name}</p>
            </div>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            aria-label="Close review modal"
            className="p-2 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition disabled:opacity-50"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} className="w-5 h-5">
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="overflow-y-auto px-5 sm:px-6 py-5 space-y-5 flex-1">
          <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200/80 rounded-lg px-3 py-2 w-fit">
            <svg viewBox="0 0 20 20" fill="currentColor" className="w-4 h-4 shrink-0">
              <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.857-9.809a.75.75 0 00-1.214-.882l-3.483 4.79-1.88-1.88a.75.75 0 10-1.06 1.061l2.5 2.5a.75.75 0 001.137-.089l4-5.5z" clipRule="evenodd" />
            </svg>
            Verified Purchase · Order #{orderId.slice(-6).toUpperCase()}
          </div>

          {error && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">
              {error}
            </div>
          )}

          <div>
            <label className="block text-sm font-bold text-slate-900 mb-2">
              Overall rating <span className="text-red-500">*</span>
            </label>
            <StarPicker value={rating} onChange={setRating} />
          </div>

          <div>
            <label htmlFor="review-headline" className="block text-sm font-bold text-slate-900 mb-1.5">
              Add a headline <span className="text-red-500">*</span>
            </label>
            <input
              id="review-headline"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={140}
              placeholder="What's most important to know?"
              className="input-primary w-full"
              required
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="review-photos" className="block text-sm font-bold text-slate-900">
                Add photos <span className="text-xs font-normal text-slate-400">(optional, up to {MAX_REVIEW_PHOTOS})</span>
              </label>
              <span className="text-xs text-slate-400">{photos.length}/{MAX_REVIEW_PHOTOS}</span>
            </div>

            <div className="flex flex-wrap gap-3">
              {photos.map((url, idx) => (
                <div key={idx} className="relative w-20 h-20 sm:w-24 sm:h-24 rounded-xl overflow-hidden border border-slate-200 bg-slate-50 group">
                  <img src={url} alt={`Upload ${idx + 1}`} className="w-full h-full object-cover" />
                  <button
                    type="button"
                    onClick={() => removePhoto(idx)}
                    aria-label={`Remove photo ${idx + 1}`}
                    className="absolute top-1 right-1 w-6 h-6 rounded-full bg-slate-900/80 hover:bg-red-600 text-white flex items-center justify-center transition"
                  >
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} className="w-3.5 h-3.5">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                    </svg>
                  </button>
                </div>
              ))}

              {photos.length < MAX_REVIEW_PHOTOS && (
                <button
                  type="button"
                  disabled={processingPhotos || submitting}
                  onClick={() => fileInputRef.current?.click()}
                  className="w-20 h-20 sm:w-24 sm:h-24 rounded-xl border-2 border-dashed border-slate-300 hover:border-blue-500 hover:bg-blue-50/50 text-slate-500 hover:text-blue-700 flex flex-col items-center justify-center gap-1 transition disabled:opacity-50"
                >
                  {processingPhotos ? (
                    <span className="text-[11px] font-semibold">Adding...</span>
                  ) : (
                    <>
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} className="w-6 h-6">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M6.827 6.175A2.31 2.31 0 015.186 7.23c-.38.054-.757.112-1.134.175C2.999 7.58 2.25 8.507 2.25 9.574V18a2.25 2.25 0 002.25 2.25h15A2.25 2.25 0 0021.75 18V9.574c0-1.067-.75-1.994-1.802-2.169a47.865 47.865 0 00-1.134-.175 2.31 2.31 0 01-1.64-1.055l-.822-1.316a2.192 2.192 0 00-1.736-1.039 48.774 48.774 0 00-5.232 0 2.192 2.192 0 00-1.736 1.039l-.821 1.316z" />
                        <path strokeLinecap="round" strokeLinejoin="round" d="M16.5 12.75a4.5 4.5 0 11-9 0 4.5 4.5 0 019 0z" />
                      </svg>
                      <span className="text-[10px] font-semibold">Add Photo</span>
                    </>
                  )}
                </button>
              )}
            </div>

            <input
              ref={fileInputRef}
              id="review-photos"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              multiple
              onChange={handlePhotoSelect}
              className="sr-only"
            />
            <p className="text-[11px] text-slate-400 mt-1.5">
              Share real photos of how the component or project looks and works. JPG, PNG, or WebP.
            </p>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="review-comment" className="block text-sm font-bold text-slate-900">
                Add a written review <span className="text-red-500">*</span>
              </label>
              <span className="text-xs text-slate-400">{comment.length}/2000</span>
            </div>
            <textarea
              id="review-comment"
              rows={5}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              maxLength={2000}
              placeholder="What did you like or dislike? How was the build quality, wiring, documentation, or delivery?"
              className="input-primary w-full resize-y"
              required
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              className="px-4 py-2.5 rounded-lg border border-slate-300 text-slate-700 text-sm font-semibold hover:bg-slate-50 transition disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || processingPhotos}
              className="px-6 py-2.5 rounded-lg bg-amber-400 hover:bg-amber-500 text-slate-900 text-sm font-bold shadow-sm transition active:scale-[0.98] disabled:opacity-50"
            >
              {submitting ? 'Submitting...' : existingReview ? 'Update Review' : 'Post Review'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

// --- Full Amazon-Style Customer Reviews Section for ProductDetailPage ---
export const ProductReviewsSection: React.FC<{
  product: Product;
  user: User | null;
  verifiedOrderId: string | null;
  reviews: Review[];
  loading: boolean;
  loadError: string | null;
  autoOpenComposer?: boolean;
  onAutoOpenConsumed?: () => void;
  onReviewSaved: (review: Review) => void;
  onReviewDeleted: (reviewId: string) => void;
  onNotify?: (message: string, type: 'success' | 'error') => void;
}> = ({
  product,
  user,
  verifiedOrderId,
  reviews,
  loading,
  loadError,
  autoOpenComposer = false,
  onAutoOpenConsumed,
  onReviewSaved,
  onReviewDeleted,
  onNotify,
}) => {
  const [starFilter, setStarFilter] = useState<number | 'photos' | 'all'>('all');
  const [sortBy, setSortBy] = useState<'recent' | 'high' | 'low'>('recent');
  const [isComposerOpen, setIsComposerOpen] = useState(false);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const userReview = useMemo(
    () => (user ? reviews.find((r) => r.userId === user.id) || null : null),
    [reviews, user]
  );

  useEffect(() => {
    if (autoOpenComposer && user && (verifiedOrderId || userReview) && !loading) {
      setIsComposerOpen(true);
      onAutoOpenConsumed?.();
    }
  }, [autoOpenComposer, user, verifiedOrderId, userReview, loading, onAutoOpenConsumed]);

  const summary = useMemo<ProductRatingSummary>(() => {
    if (reviews.length === 0) return { average: 0, count: 0 };
    const sum = reviews.reduce((acc, r) => acc + r.rating, 0);
    return {
      average: Number((sum / reviews.length).toFixed(1)),
      count: reviews.length,
    };
  }, [reviews]);

  const starCounts = useMemo(() => {
    const counts: Record<number, number> = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
    reviews.forEach((r) => {
      if (counts[r.rating] !== undefined) counts[r.rating] += 1;
    });
    return counts;
  }, [reviews]);

  const galleryEntries = useMemo<GalleryPhotoEntry[]>(() => {
    const list: GalleryPhotoEntry[] = [];
    reviews.forEach((review) => {
      (review.photos || []).forEach((photo) => {
        list.push({ url: photo.dataUrl, review });
      });
    });
    return list;
  }, [reviews]);

  const filteredReviews = useMemo(() => {
    let list = [...reviews];
    if (starFilter === 'photos') {
      list = list.filter((r) => (r.photos && r.photos.length > 0) || r.photoCount > 0);
    } else if (typeof starFilter === 'number') {
      list = list.filter((r) => r.rating === starFilter);
    }

    if (sortBy === 'high') {
      list.sort((a, b) => b.rating - a.rating || new Date(b.date).getTime() - new Date(a.date).getTime());
    } else if (sortBy === 'low') {
      list.sort((a, b) => a.rating - b.rating || new Date(b.date).getTime() - new Date(a.date).getTime());
    } else {
      list.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
    }
    return list;
  }, [reviews, starFilter, sortBy]);

  const openPhotoInLightbox = (url: string, reviewId: string) => {
    const idx = galleryEntries.findIndex((e) => e.url === url && e.review.id === reviewId);
    if (idx >= 0) setLightboxIndex(idx);
  };

  const handleOpenComposer = () => {
    if (!user) return;
    if (user.emailVerified === false) {
      onNotify?.('Please verify your email address before posting a review.', 'error');
      return;
    }
    setIsComposerOpen(true);
  };

  const handleDelete = async (review: Review) => {
    setDeletingId(review.id);
    try {
      await dataService.deleteReview(review);
      onReviewDeleted(review.id);
      setConfirmDeleteId(null);
      onNotify?.('Review deleted.', 'success');
    } catch (err) {
      console.error('Failed to delete review:', err);
      onNotify?.(extractReadableError(err, 'Could not delete review.'), 'error');
    } finally {
      setDeletingId(null);
    }
  };

  // Never display an empty review section or 0% bars before the 1st review exists
  if (loading) {
    return null;
  }

  if (!loadError && reviews.length === 0) {
    const canWriteFirstReview = Boolean(user && (verifiedOrderId || userReview));
    if (!canWriteFirstReview) {
      return null;
    }
    return (
      <section id="customer-reviews" className="bg-white rounded-2xl shadow-sm border border-slate-200/80 p-5 sm:p-6 mb-12 scroll-mt-24">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Share your feedback</h2>
            <p className="text-sm text-slate-600 mt-0.5">
              Your order is delivered. Rate this product and upload photos for fellow buyers.
            </p>
          </div>
          <button
            type="button"
            onClick={handleOpenComposer}
            className="px-5 py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-sm font-bold shadow-sm transition shrink-0"
          >
            Write a Review
          </button>
        </div>

        {user && (verifiedOrderId || userReview) && (
          <ReviewComposerModal
            isOpen={isComposerOpen}
            product={{ id: product.id, name: product.name, image: product.images[0] }}
            orderId={userReview?.orderId || verifiedOrderId || ''}
            user={user}
            existingReview={userReview}
            onClose={() => setIsComposerOpen(false)}
            onSaved={(saved) => {
              onReviewSaved(saved);
              onNotify?.('Thank you! Your verified review is now live.', 'success');
            }}
          />
        )}
      </section>
    );
  }

  return (
    <section id="customer-reviews" className="bg-white rounded-2xl shadow-sm border border-slate-200/80 p-5 sm:p-8 mb-12 scroll-mt-24">
      <div className="grid lg:grid-cols-12 gap-8 lg:gap-10">
        {/* Left Summary Column */}
        <div className="lg:col-span-4 space-y-6">
          <div>
            <h2 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight mb-2">
              Customer reviews
            </h2>
            {summary.count > 0 ? (
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <RealStarRating rating={summary.average} count={summary.count} size="lg" showEmptyLabel={false} showCount={false} />
                  <span className="text-sm font-semibold text-slate-700">out of 5</span>
                </div>
                <p className="text-xs text-slate-500">
                  {summary.count} verified customer rating{summary.count === 1 ? '' : 's'}
                </p>
              </div>
            ) : (
              <p className="text-sm text-slate-500">No verified customer reviews yet.</p>
            )}
          </div>

          {/* Rating Distribution Bars */}
          <div className="space-y-2.5">
            {[5, 4, 3, 2, 1].map((star) => {
              const count = starCounts[star];
              const pct = summary.count > 0 ? Math.round((count / summary.count) * 100) : 0;
              const isSelected = starFilter === star;
              return (
                <button
                  key={star}
                  type="button"
                  onClick={() => setStarFilter(isSelected ? 'all' : star)}
                  disabled={summary.count === 0}
                  className={`w-full flex items-center gap-3 text-xs sm:text-sm group disabled:opacity-60 rounded-md px-1 py-0.5 -mx-1 transition ${
                    isSelected ? 'bg-amber-50' : 'hover:bg-slate-50'
                  }`}
                >
                  <span className="w-11 text-left font-medium text-blue-700 group-hover:underline shrink-0">
                    {star} star
                  </span>
                  <div className="flex-1 h-4 rounded-sm bg-slate-100 border border-slate-200 overflow-hidden">
                    <div
                      className="h-full bg-amber-400 transition-all duration-300"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <span className="w-10 text-right text-slate-600 font-medium shrink-0">{pct}%</span>
                </button>
              );
            })}
          </div>

          {/* Review Callout */}
          <div className="pt-5 border-t border-slate-200 space-y-2.5">
            <h3 className="text-base font-bold text-slate-900">Review this product</h3>
            {!user ? (
              <>
                <p className="text-xs sm:text-sm text-slate-600">
                  Purchased this item? Sign in to share photos and feedback with other students.
                </p>
                <Link
                  to="/login"
                  className="inline-flex w-full items-center justify-center px-4 py-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-900 text-sm font-semibold transition"
                >
                  Sign in to write a review
                </Link>
              </>
            ) : verifiedOrderId || userReview ? (
              <>
                <p className="text-xs sm:text-sm text-slate-600">
                  {userReview
                    ? `You rated this ${userReview.rating} out of 5 stars. You can update your review or photos anytime.`
                    : 'Your purchase is verified. Share how it worked in your project and upload photos.'}
                </p>
                <button
                  type="button"
                  onClick={handleOpenComposer}
                  className="w-full px-4 py-2.5 rounded-lg bg-amber-400 hover:bg-amber-500 text-slate-900 text-sm font-bold shadow-sm transition active:scale-[0.98]"
                >
                  {userReview ? 'Edit your review' : 'Write a customer review'}
                </button>
              </>
            ) : (
              <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3.5 text-xs sm:text-sm text-slate-600 flex items-start gap-2.5">
                <svg viewBox="0 0 20 20" fill="currentColor" className="w-4 h-4 text-slate-400 shrink-0 mt-0.5">
                  <path fillRule="evenodd" d="M10 1a4.5 4.5 0 00-4.5 4.5V9H5a2 2 0 00-2 2v6a2 2 0 002 2h10a2 2 0 002-2v-6a2 2 0 00-2-2h-.5V5.5A4.5 4.5 0 0010 1zm3 8V5.5a3 3 0 10-6 0V9h6z" clipRule="evenodd" />
                </svg>
                <span>
                  Reviews are restricted to verified buyers. Purchase this product to post a review and upload photos.
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Right Reviews Column */}
        <div className="lg:col-span-8 space-y-6">
          {/* Customer Photos Strip */}
          {galleryEntries.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-slate-900">
                  Reviews with images ({galleryEntries.length})
                </h3>
                <button
                  type="button"
                  onClick={() => setStarFilter(starFilter === 'photos' ? 'all' : 'photos')}
                  className="text-xs font-semibold text-blue-600 hover:underline"
                >
                  {starFilter === 'photos' ? 'Show all reviews' : 'Filter by photos'}
                </button>
              </div>
              <div className="flex gap-2.5 overflow-x-auto no-scrollbar pb-1">
                {galleryEntries.slice(0, 12).map((entry, idx) => (
                  <button
                    key={`${entry.review.id}-${idx}`}
                    type="button"
                    onClick={() => setLightboxIndex(idx)}
                    className="w-20 h-20 sm:w-24 sm:h-24 shrink-0 rounded-xl overflow-hidden border border-slate-200 hover:border-blue-500 transition bg-slate-50"
                  >
                    <img
                      src={entry.url}
                      alt={entry.review.title}
                      className="w-full h-full object-cover hover:scale-105 transition-transform duration-200"
                    />
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Filter & Sort Controls */}
          {reviews.length > 0 && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                <button
                  type="button"
                  onClick={() => setStarFilter('all')}
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold border whitespace-nowrap transition ${
                    starFilter === 'all'
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  All ({reviews.length})
                </button>
                {galleryEntries.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setStarFilter('photos')}
                    className={`px-3 py-1.5 rounded-full text-xs font-semibold border whitespace-nowrap transition ${
                      starFilter === 'photos'
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    With photos
                  </button>
                )}
                {[5, 4, 3, 2, 1].filter((s) => starCounts[s] > 0).map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setStarFilter(s)}
                    className={`px-3 py-1.5 rounded-full text-xs font-semibold border whitespace-nowrap transition ${
                      starFilter === s
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    {s}★ ({starCounts[s]})
                  </button>
                ))}
              </div>

              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as 'recent' | 'high' | 'low')}
                aria-label="Sort reviews"
                className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs sm:text-sm font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500 w-fit"
              >
                <option value="recent">Most recent</option>
                <option value="high">Top rated</option>
                <option value="low">Lowest rated</option>
              </select>
            </div>
          )}

          {/* Reviews Stream */}
          {loading ? (
            <div className="py-12 text-center text-sm text-slate-500">Loading verified reviews...</div>
          ) : loadError ? (
            <div className="rounded-xl bg-amber-50 border border-amber-200 p-4 text-sm text-amber-800">
              {loadError}
            </div>
          ) : reviews.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/60 py-12 px-4 text-center">
              <p className="font-semibold text-slate-800 mb-1">No customer reviews yet</p>
              <p className="text-sm text-slate-500">
                Be the first verified buyer to share feedback and real photos of this product.
              </p>
            </div>
          ) : filteredReviews.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 py-10 px-4 text-center">
              <p className="text-sm text-slate-600 mb-3">No reviews match this filter.</p>
              <button
                type="button"
                onClick={() => setStarFilter('all')}
                className="text-xs font-bold text-blue-600 hover:underline"
              >
                Clear filter
              </button>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {filteredReviews.map((review) => {
                const isAuthor = Boolean(user && user.id === review.userId);
                const canDelete = isAuthor || user?.role === 'admin';
                const reviewPhotos = review.photos || [];
                return (
                  <article key={review.id} className="py-5 first:pt-1 last:pb-1 space-y-2.5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-8 h-8 rounded-full bg-slate-100 border border-slate-200 text-slate-700 text-xs font-bold flex items-center justify-center shrink-0">
                          {review.userName.charAt(0).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-slate-900 truncate">{review.userName}</div>
                          <div className="flex flex-wrap items-center gap-x-2 text-[11px] text-slate-500">
                            {review.verifiedPurchase && (
                              <span className="font-semibold text-emerald-700 inline-flex items-center gap-0.5">
                                <svg viewBox="0 0 20 20" fill="currentColor" className="w-3.5 h-3.5">
                                  <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.857-9.809a.75.75 0 00-1.214-.882l-3.483 4.79-1.88-1.88a.75.75 0 10-1.06 1.061l2.5 2.5a.75.75 0 001.137-.089l4-5.5z" clipRule="evenodd" />
                                </svg>
                                Verified Purchase
                              </span>
                            )}
                            <span>{formatReviewDate(review.date)}</span>
                          </div>
                        </div>
                      </div>

                      {(isAuthor || canDelete) && (
                        <div className="flex items-center gap-2 shrink-0">
                          {isAuthor && (
                            <button
                              type="button"
                              onClick={handleOpenComposer}
                              className="text-xs font-semibold text-blue-600 hover:underline"
                            >
                              Edit
                            </button>
                          )}
                          {canDelete && confirmDeleteId === review.id ? (
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={deletingId === review.id}
                                onClick={() => void handleDelete(review)}
                                className="text-xs font-bold text-white bg-red-600 hover:bg-red-700 px-2.5 py-1 rounded-md transition disabled:opacity-50"
                              >
                                {deletingId === review.id ? 'Deleting...' : 'Confirm'}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="text-xs font-semibold text-slate-500 hover:text-slate-800 px-1.5 py-1"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            canDelete && (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(review.id)}
                                className="text-xs font-semibold text-slate-400 hover:text-red-600 transition"
                              >
                                Delete
                              </button>
                            )
                          )}
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <RealStarRating rating={review.rating} count={1} size="sm" showEmptyLabel={false} showCount={false} showValue={false} />
                      <h4 className="font-bold text-slate-900 text-sm sm:text-base">{review.title}</h4>
                    </div>

                    <p className="text-sm text-slate-700 whitespace-pre-line leading-relaxed">
                      {review.comment}
                    </p>

                    {reviewPhotos.length > 0 && (
                      <div className="flex flex-wrap gap-2.5 pt-1">
                        {reviewPhotos.map((photo) => (
                          <button
                            key={photo.id}
                            type="button"
                            onClick={() => openPhotoInLightbox(photo.dataUrl, review.id)}
                            className="w-20 h-20 sm:w-24 sm:h-24 rounded-xl overflow-hidden border border-slate-200 hover:border-blue-500 transition bg-slate-50"
                          >
                            <img
                              src={photo.dataUrl}
                              alt={`Customer photo for ${review.title}`}
                              className="w-full h-full object-cover hover:scale-105 transition-transform duration-200"
                            />
                          </button>
                        ))}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {user && (verifiedOrderId || userReview) && (
        <ReviewComposerModal
          isOpen={isComposerOpen}
          product={{ id: product.id, name: product.name, image: product.images[0] }}
          orderId={userReview?.orderId || verifiedOrderId || ''}
          user={user}
          existingReview={userReview}
          onClose={() => setIsComposerOpen(false)}
          onSaved={(saved) => {
            onReviewSaved(saved);
            onNotify?.(userReview ? 'Your review has been updated!' : 'Thank you! Your verified review is now live.', 'success');
          }}
        />
      )}

      {lightboxIndex !== null && galleryEntries.length > 0 && (
        <ReviewPhotoLightbox
          entries={galleryEntries}
          activeIndex={lightboxIndex}
          onChangeIndex={setLightboxIndex}
          onClose={() => setLightboxIndex(null)}
        />
      )}
    </section>
  );
};
