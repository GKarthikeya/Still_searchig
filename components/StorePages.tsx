
import React, { useState, useEffect, useMemo, useRef } from 'react';
import { Product, CartItem, Category, User, Order, OrderStatus, CancelledBy, CustomProjectRequest, Ad, Address, ProductRatingSummary, Review, ADMIN_PHONE_NUMBER } from '../types';
import { dataService, geminiService } from '../services/dataService';
import { Link, useNavigate, Navigate, useParams, useSearchParams } from 'react-router-dom';
import { validateIndianMobile } from '../utils/phoneValidation';
import {
  CancelReasonModal,
  USER_ORDER_CANCEL_REASONS,
  USER_PROJECT_CANCEL_REASONS,
} from './CancelReasonModal';
import { RealStarRating, ProductReviewsSection } from './ProductReviews';
import { UpiPaymentCard } from './UpiPaymentCard';

// Icons
const ShoppingCartIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-6 h-6">
    <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 3h1.386c.51 0 .955.343 1.087.835l.383 1.437M7.5 14.25a3 3 0 00-3 3h15.75m-12.75-3h11.218c1.121-2.3 2.1-4.684 2.924-7.138a60.114 60.114 0 00-16.536-1.84M7.5 14.25L5.106 5.272M6 20.25a.75.75 0 11-1.5 0 .75.75 0 011.5 0zm12.75 0a.75.75 0 11-1.5 0 .75.75 0 011.5 0z" />
  </svg>
);

const SearchIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-5 h-5">
    <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.607 10.607z" />
  </svg>
);

const HeartIcon = ({ filled = false }: { filled?: boolean }) => (
  <svg xmlns="http://www.w3.org/2000/svg" fill={filled ? "currentColor" : "none"} viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className={`w-5 h-5 ${filled ? "text-red-500" : "text-gray-400"}`}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M21 8.25c0-2.485-2.099-4.5-4.688-4.5-1.935 0-3.597 1.126-4.312 2.733-.715-1.607-2.377-2.733-4.313-2.733C5.1 3.75 3 5.765 3 8.25c0 7.22 9 12 9 12s9-4.78 9-12Z" />
  </svg>
);

// --- Sub-components ---

export const ProductCard: React.FC<{ 
  product: Product; 
  isWishlisted: boolean;
  ratingSummary?: ProductRatingSummary;
  onAddToCart: (p: Product) => void; 
  onBuyNow: (p: Product) => void;
  onView: (p: Product) => void;
  onToggleWishlist: (p: Product) => void;
}> = ({ product, isWishlisted, ratingSummary, onAddToCart, onBuyNow, onView, onToggleWishlist }) => (
  <div className="bg-white rounded-xl shadow-sm hover:shadow-xl transition-all duration-300 border border-gray-100 overflow-hidden group flex flex-col h-full animate-slide-up relative">
    <button 
      onClick={(e) => { e.stopPropagation(); onToggleWishlist(product); }}
      className="absolute top-2 right-2 z-10 p-2 bg-white/80 backdrop-blur rounded-full shadow-sm hover:bg-white transition-colors"
    >
      <HeartIcon filled={isWishlisted} />
    </button>
    <div className="h-40 md:h-48 overflow-hidden bg-gray-50 relative cursor-pointer" onClick={() => onView(product)}>
      <img src={product.images[0]} alt={product.name} referrerPolicy="no-referrer" className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" />
      <span className="absolute top-2 left-2 bg-white/90 backdrop-blur text-slate-800 text-[10px] md:text-xs font-bold px-2 py-1 rounded-md shadow-sm border border-gray-100">
        {product.category}
      </span>
      {product.images.length > 1 && (
        <span className="absolute bottom-2 right-2 bg-black/50 text-white text-[10px] px-1.5 py-0.5 rounded">
           +{product.images.length - 1}
        </span>
      )}
    </div>
    <div className="p-3 md:p-4 flex-grow flex flex-col justify-between">
      <div onClick={() => onView(product)} className="cursor-pointer">
        <div className="flex justify-between items-start">
           <h3 className="font-semibold text-base md:text-lg text-gray-800 line-clamp-1 group-hover:text-blue-600 transition-colors">{product.name}</h3>
        </div>
        <RealStarRating
          rating={ratingSummary?.average || 0}
          count={ratingSummary?.count || 0}
          size="sm"
        />
        <p className="text-xs md:text-sm text-gray-500 line-clamp-2 mt-1">{product.description}</p>
      </div>
      <div className="mt-4">
        <div className="mb-3 flex items-baseline gap-2">
           <span className="text-base md:text-lg font-bold text-slate-900">₹{product.price}</span>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <button
            onClick={() => onAddToCart(product)}
            className="bg-white border border-slate-200 text-slate-800 hover:bg-gray-50 px-2 py-1.5 md:py-2 rounded-lg text-xs md:text-sm font-medium transition-all"
          >
            Add
          </button>
          <button
            onClick={() => onBuyNow(product)}
            className="bg-yellow-400 hover:bg-yellow-500 text-blue-900 px-2 py-1.5 md:py-2 rounded-lg text-xs md:text-sm font-bold transition-all shadow-sm active:scale-95"
          >
            Buy Now
          </button>
        </div>
      </div>
    </div>
  </div>
);

// --- Helpers for Order Tracking ---

const OrderTrackingStepper: React.FC<{
  status: OrderStatus;
  cancellationReason?: string;
  cancelledBy?: CancelledBy;
  cancelledAt?: string;
}> = ({ status, cancellationReason, cancelledBy, cancelledAt }) => {
  const steps = [
    { label: 'Order Placed', status: 'Pending' },
    { label: 'Processing', status: 'Processing' },
    { label: 'Shipped', status: 'Shipped' },
    { label: 'Delivered', status: 'Delivered' }
  ];

  const statusOrder = ['Pending', 'Processing', 'Shipped', 'Delivered'];
  const currentStepIndex = statusOrder.indexOf(status);
  const isCancelled = status === 'Cancelled';

  if (isCancelled) {
      return (
          <div className="w-full py-6">
              <div className="bg-red-50 border border-red-200 text-red-800 px-4 py-4 rounded-xl flex items-start gap-3">
                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-6 h-6 shrink-0 mt-0.5 text-red-600">
                    <path fillRule="evenodd" d="M12 2.25c-5.385 0-9.75 4.365-9.75 9.75s4.365 9.75 9.75 9.75 9.75-4.365 9.75-9.75S17.385 2.25 12 2.25zm-1.72 6.97a.75.75 0 10-1.06 1.06L10.94 12l-1.72 1.72a.75.75 0 101.06 1.06L12 13.06l1.72 1.72a.75.75 0 101.06-1.06L13.06 12l1.72-1.72a.75.75 0 10-1.06-1.06L12 10.94l-1.72-1.72z" clipRule="evenodd" />
                  </svg>
                  <div className="space-y-1">
                    <div className="font-bold">
                      This order has been cancelled{cancelledBy === 'admin' ? ' by the store' : cancelledBy === 'user' ? ' by you' : ''}.
                    </div>
                    {cancellationReason && (
                      <div className="text-sm text-red-700">
                        <span className="font-semibold">Reason:</span> {cancellationReason}
                      </div>
                    )}
                    {cancelledAt && !Number.isNaN(new Date(cancelledAt).getTime()) && (
                      <div className="text-xs text-red-600/80">
                        Cancelled on {new Date(cancelledAt).toLocaleString('en-IN')}
                      </div>
                    )}
                  </div>
              </div>
          </div>
      )
  }

  return (
    <div className="w-full py-8">
      <div className="flex items-center w-full">
         {steps.map((step, index) => {
            const isCompleted = index <= currentStepIndex;
            const isCurrent = index === currentStepIndex;
            const isLast = index === steps.length - 1;

            return (
                <React.Fragment key={index}>
                    <div className="relative flex flex-col items-center">
                        <div className={`w-8 h-8 md:w-10 md:h-10 rounded-full flex items-center justify-center border-2 z-10 transition-colors duration-300 ${
                            isCompleted ? 'bg-green-600 border-green-600 text-white' : 'bg-white border-gray-300 text-gray-300'
                        }`}>
                            {index < currentStepIndex || status === 'Delivered' ? (
                                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5 md:w-6 md:h-6">
                                  <path fillRule="evenodd" d="M19.916 4.626a.75.75 0 01.208 1.04l-9 13.5a.75.75 0 01-1.154.114l-6-6a.75.75 0 011.06-1.06l5.353 5.353 8.493-12.739a.75.75 0 011.04-.208z" clipRule="evenodd" />
                                </svg>
                            ) : (
                                <span className={`text-xs md:text-sm font-bold ${isCurrent ? 'text-green-600' : ''}`}>{index + 1}</span>
                            )}
                        </div>
                        <div className={`absolute top-12 whitespace-nowrap text-[10px] md:text-xs font-bold ${
                            isCompleted ? 'text-green-700' : 'text-gray-400'
                        }`}>
                            {step.label}
                        </div>
                    </div>
                    {!isLast && (
                        <div className={`flex-1 h-1 mx-2 rounded ${
                             index < currentStepIndex ? 'bg-green-600' : 'bg-gray-200'
                        }`}></div>
                    )}
                </React.Fragment>
            );
         })}
      </div>
    </div>
  );
};

// --- Pages ---

export const HomePage: React.FC<{
  products: Product[];
  wishlist: string[];
  reviewRatings?: Record<string, ProductRatingSummary>;
  onAddToCart: (p: Product) => void;
  onBuyNow: (p: Product) => void;
  onViewProduct: (p: Product) => void;
  onToggleWishlist: (p: Product) => void;
  onOpenProjectInquiry?: () => void;
  isNavbarVisible?: boolean;
}> = ({ products, wishlist, reviewRatings, onAddToCart, onBuyNow, onViewProduct, onToggleWishlist, onOpenProjectInquiry, isNavbarVisible = true }) => {
  const navigate = useNavigate();
  const [searchTerm, setSearchTerm] = useState('');
  const [filterCategory, setFilterCategory] = useState<string>('All');
  const [sortOrder, setSortOrder] = useState<'low' | 'high' | 'none'>('none');
  const [currentAdIndex, setCurrentAdIndex] = useState(0);
  const [isTransitioning, setIsTransitioning] = useState(true);
  const [isDragging, setIsDragging] = useState(false);
  const [dragOffsetPx, setDragOffsetPx] = useState(0);
  const [autoScrollTick, setAutoScrollTick] = useState(0);
  const [ads, setAds] = useState<Ad[]>([]);

  const carouselRef = useRef<HTMLDivElement | null>(null);
  const pointerActiveRef = useRef(false);
  const pointerIdRef = useRef<number | null>(null);
  const startXRef = useRef(0);
  const startYRef = useRef(0);
  const dragLockedAxisRef = useRef<'x' | 'y' | null>(null);
  const didSwipeRef = useRef(false);
  const dragOffsetRef = useRef(0);

  useEffect(() => {
    let active = true;
    dataService
      .getAds()
      .then((list) => {
        if (active) {
          setAds(list);
          setIsTransitioning(false);
          setCurrentAdIndex(list.length > 1 ? 1 : 0);
        }
      })
      .catch((err) => console.error('Failed to load ads:', err));
    return () => {
      active = false;
    };
  }, []);

  // Leading clone (last ad) + real ads + trailing clone (first ad) for seamless infinite swipe in both directions
  const extendedAds = useMemo(() => {
    if (ads.length === 0) return [];
    if (ads.length === 1) return ads;
    return [ads[ads.length - 1], ...ads, ads[0]];
  }, [ads]);

  const activeDotIndex =
    ads.length > 1 ? (currentAdIndex - 1 + ads.length) % ads.length : 0;

  useEffect(() => {
    if (ads.length <= 1 || isDragging) return;
    const interval = setInterval(() => {
      setIsTransitioning(true);
      setCurrentAdIndex((prev) => Math.min(ads.length + 1, prev + 1));
    }, 5000);
    return () => clearInterval(interval);
  }, [ads.length, isDragging, autoScrollTick]);

  useEffect(() => {
    if (ads.length <= 1 || isDragging) return;
    if (currentAdIndex === ads.length + 1) {
      const timeout = setTimeout(() => {
        setIsTransitioning(false);
        setCurrentAdIndex(1);
      }, 520);
      return () => clearTimeout(timeout);
    }
    if (currentAdIndex === 0) {
      const timeout = setTimeout(() => {
        setIsTransitioning(false);
        setCurrentAdIndex(ads.length);
      }, 520);
      return () => clearTimeout(timeout);
    }
  }, [currentAdIndex, ads.length, isDragging]);

  const filteredProducts = useMemo(() => {
    let res = products.filter(p =>
      p.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      p.description.toLowerCase().includes(searchTerm.toLowerCase())
    );

    if (filterCategory !== 'All') {
      res = res.filter(p => p.category === filterCategory);
    }

    if (sortOrder === 'low') {
      res.sort((a, b) => a.price - b.price);
    } else if (sortOrder === 'high') {
      res.sort((a, b) => b.price - a.price);
    }
    return res;
  }, [products, searchTerm, filterCategory, sortOrder]);

  const goToNextAd = () => {
    if (ads.length <= 1) return;
    setIsTransitioning(true);
    setCurrentAdIndex((prev) => {
      if (prev >= ads.length + 1) return ads.length + 1;
      return prev + 1;
    });
    setAutoScrollTick((t) => t + 1);
  };

  const goToPrevAd = () => {
    if (ads.length <= 1) return;
    setIsTransitioning(true);
    setCurrentAdIndex((prev) => {
      if (prev <= 0) return 0;
      return prev - 1;
    });
    setAutoScrollTick((t) => t + 1);
  };

  const handleDotClick = (idx: number) => {
    setIsTransitioning(true);
    setCurrentAdIndex(ads.length > 1 ? idx + 1 : 0);
    setAutoScrollTick((t) => t + 1);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (ads.length <= 1) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (e.target instanceof Element && e.target.closest('button')) return;

    // If the user grabbed a wrapping clone mid-reset, normalize immediately before dragging
    if (currentAdIndex === ads.length + 1) {
      setIsTransitioning(false);
      setCurrentAdIndex(1);
    } else if (currentAdIndex === 0) {
      setIsTransitioning(false);
      setCurrentAdIndex(ads.length);
    }

    pointerActiveRef.current = true;
    pointerIdRef.current = e.pointerId;
    startXRef.current = e.clientX;
    startYRef.current = e.clientY;
    dragLockedAxisRef.current = null;
    didSwipeRef.current = false;
    dragOffsetRef.current = 0;
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!pointerActiveRef.current || pointerIdRef.current !== e.pointerId) return;
    const dx = e.clientX - startXRef.current;
    const dy = e.clientY - startYRef.current;

    if (!dragLockedAxisRef.current) {
      if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return;
      if (Math.abs(dx) >= Math.abs(dy)) {
        dragLockedAxisRef.current = 'x';
        setIsDragging(true);
        setIsTransitioning(false);
        e.currentTarget.setPointerCapture?.(e.pointerId);
      } else {
        dragLockedAxisRef.current = 'y';
        pointerActiveRef.current = false;
        return;
      }
    }

    if (dragLockedAxisRef.current === 'x') {
      didSwipeRef.current = Math.abs(dx) > 10;
      dragOffsetRef.current = dx;
      setDragOffsetPx(dx);
    }
  };

  const finishPointerDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!pointerActiveRef.current && !isDragging) return;
    if (pointerIdRef.current !== null && pointerIdRef.current !== e.pointerId) return;

    const dx = dragOffsetRef.current;
    const wasHorizontal = dragLockedAxisRef.current === 'x';
    const width = carouselRef.current?.clientWidth || 320;
    const threshold = Math.min(80, width * 0.18);

    pointerActiveRef.current = false;
    pointerIdRef.current = null;
    dragLockedAxisRef.current = null;
    dragOffsetRef.current = 0;

    setIsDragging(false);
    setDragOffsetPx(0);
    setIsTransitioning(true);

    if (wasHorizontal) {
      if (dx <= -threshold) {
        goToNextAd();
      } else if (dx >= threshold) {
        goToPrevAd();
      } else {
        setAutoScrollTick((t) => t + 1);
      }
    }
  };

  const handleAdAction = (link: string) => {
    if (didSwipeRef.current) {
      didSwipeRef.current = false;
      return;
    }
    if (link.startsWith('http')) {
        window.open(link, '_blank');
    } else if (link.startsWith('filter:')) {
        setFilterCategory(link.split(':')[1]);
        const el = document.getElementById('store-section');
        if (el) el.scrollIntoView({ behavior: 'smooth' });
    } else if (link.startsWith('/')) {
        navigate(link);
    } else {
        const el = document.getElementById('store-section');
        if (el) el.scrollIntoView({ behavior: 'smooth' });
    }
  };

  return (
    <div className="space-y-6 md:space-y-8 pb-10">
      {ads.length > 0 && (
        <div
          ref={carouselRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={finishPointerDrag}
          onPointerCancel={finishPointerDrag}
          className="relative rounded-2xl overflow-hidden shadow-xl h-[190px] md:h-96 mx-4 mt-4 md:mt-6 bg-gray-900 group touch-pan-y select-none cursor-grab active:cursor-grabbing"
        >
          {extendedAds.map((ad, index) => (
            <div
              key={`${ad.id}-${index}`}
              className={`absolute inset-0 w-full h-full flex items-center p-6 md:p-10 ${
                isTransitioning && !isDragging ? 'transition-transform duration-500 ease-out' : ''
              }`}
              style={{
                transform: `translateX(calc(${(index - currentAdIndex) * 100}% + ${dragOffsetPx}px))`,
              }}
            >
              {/* Background */}
              <div className="absolute inset-0 z-0 pointer-events-none">
                 {ad.type === 'video' ? (
                     <video 
                        src={ad.source} 
                        autoPlay 
                        loop 
                        muted 
                        playsInline 
                        className="w-full h-full object-cover opacity-60" 
                     />
                 ) : ad.type === 'image' ? (
                     <img 
                        src={ad.source} 
                        alt="Background" 
                        referrerPolicy="no-referrer"
                        draggable={false}
                        className="w-full h-full object-cover opacity-60" 
                     />
                 ) : (
                     <div className={`w-full h-full bg-gradient-to-r ${ad.source}`}></div>
                 )}
                 {/* Overlay for better text readability */}
                 <div className="absolute inset-0 bg-black/40"></div>
              </div>

              <div className="max-w-2xl z-10 relative pl-2 md:pl-4 text-white">
                <div className="text-4xl md:text-6xl mb-4 opacity-20 absolute -top-8 -left-4 md:-top-12 md:-left-8">{ad.icon}</div>
                <h2 className="text-2xl md:text-5xl font-extrabold mb-2 tracking-tight relative leading-tight drop-shadow-md">
                  {ad.title}
                </h2>
                <p className="text-xs md:text-lg italic text-white/90 mb-3 relative drop-shadow">
                  {ad.quote}
                </p>
                <p className="text-sm md:text-lg text-white font-medium mb-6 md:mb-8 relative max-w-lg leading-relaxed hidden md:block drop-shadow">
                  {ad.description}
                </p>
                <button
                  type="button"
                  onClick={() => handleAdAction(ad.link)}
                  className="bg-white text-slate-900 px-4 py-1.5 md:px-8 md:py-3 rounded-lg text-xs md:text-base font-bold shadow-lg hover:bg-gray-100 hover:scale-105 transition-all transform active:scale-95"
                >
                  {ad.cta}
                </button>
              </div>
            </div>
          ))}

          {ads.length > 1 && (
            <>
              <button
                type="button"
                onClick={goToPrevAd}
                aria-label="Previous slide"
                className="hidden md:flex items-center justify-center absolute left-3 top-1/2 -translate-y-1/2 z-20 w-10 h-10 rounded-full bg-black/30 hover:bg-black/55 text-white opacity-0 group-hover:opacity-100 transition"
              >
                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor" className="w-5 h-5">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 19.5L8.25 12l7.5-7.5" />
                </svg>
              </button>
              <button
                type="button"
                onClick={goToNextAd}
                aria-label="Next slide"
                className="hidden md:flex items-center justify-center absolute right-3 top-1/2 -translate-y-1/2 z-20 w-10 h-10 rounded-full bg-black/30 hover:bg-black/55 text-white opacity-0 group-hover:opacity-100 transition"
              >
                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor" className="w-5 h-5">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M8.25 4.5l7.5 7.5-7.5 7.5" />
                </svg>
              </button>
            </>
          )}

          <div className="absolute bottom-4 left-1/2 transform -translate-x-1/2 flex space-x-2 z-20">
            {ads.map((_, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => handleDotClick(idx)}
                className={`h-1.5 md:h-2 rounded-full transition-all duration-300 shadow-sm ${
                  activeDotIndex === idx ? 'bg-white w-6 md:w-8' : 'bg-white/40 hover:bg-white/70 w-2'
                }`}
                aria-label={`Go to slide ${idx + 1}`}
              />
            ))}
          </div>
        </div>
      )}

      <div
        className={`sticky z-20 bg-slate-50/75 backdrop-blur-xl backdrop-saturate-150 border-b border-slate-200/70 py-3.5 md:py-4 transition-[top] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
          isNavbarVisible ? 'top-14 md:top-16' : 'top-0'
        }`}
        id="store-section"
      >
        <div className="max-w-[1600px] mx-auto px-4 flex flex-col md:flex-row gap-3 md:gap-4 items-center justify-between">
          <div className="relative w-full md:w-96 group">
            <div className="absolute inset-y-0 left-0 pl-3.5 z-10 flex items-center pointer-events-none text-slate-600 group-focus-within:text-blue-600 transition-colors duration-150">
              <SearchIcon />
            </div>
            <input
              type="text"
              placeholder="Search components..."
              className="pl-11 pr-9 w-full py-2.5 rounded-full border border-slate-200/90 bg-white/90 focus:bg-white focus:ring-2 focus:ring-blue-500 focus:border-transparent focus:outline-none transition-all duration-150 shadow-sm text-sm text-slate-900 placeholder:text-slate-400"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm('')}
                aria-label="Clear search"
                className="absolute inset-y-0 right-0 pr-3 z-10 flex items-center text-slate-400 hover:text-slate-700 transition-colors"
              >
                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-4 h-4">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            )}
          </div>

          <div className="flex w-full md:w-auto items-center gap-2 overflow-x-auto no-scrollbar pb-1 md:pb-0 mask-image-r">
            {['All', Category.COMPONENT, Category.PROJECT, Category.TOOL].map(cat => (
              <button
                key={cat}
                type="button"
                onClick={() => setFilterCategory(cat)}
                className={`px-4 py-1.5 min-h-[38px] rounded-full text-xs md:text-sm font-semibold whitespace-nowrap transition-all duration-150 active:scale-95 flex-shrink-0 border ${
                  filterCategory === cat
                    ? 'bg-slate-900 text-white border-slate-900 shadow-sm'
                    : 'bg-white/80 backdrop-blur-sm text-slate-600 border-slate-200/80 hover:bg-white hover:text-slate-900'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="w-full md:w-auto">
             <select
               className="w-full md:w-auto min-h-[38px] p-2 px-4 rounded-lg border border-slate-200/70 bg-white/80 backdrop-blur-sm text-sm font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500 cursor-pointer shadow-sm hover:bg-white transition-all duration-150"
               value={sortOrder}
               onChange={(e) => setSortOrder(e.target.value as any)}
             >
               <option value="none">Sort: Recommended</option>
               <option value="low">Price: Low to High</option>
               <option value="high">Price: High to Low</option>
             </select>
          </div>
        </div>
      </div>

      <div className="max-w-[1600px] mx-auto px-4">
        {filteredProducts.length === 0 ? (
          <div className="text-center py-20 text-gray-500">
            <p className="text-xl">No products found matching your criteria.</p>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 md:gap-6">
            {filteredProducts.map(p => (
              <ProductCard
                key={p.id}
                product={p}
                isWishlisted={wishlist.includes(p.id)}
                ratingSummary={reviewRatings?.[p.id]}
                onAddToCart={onAddToCart}
                onBuyNow={onBuyNow}
                onView={onViewProduct}
                onToggleWishlist={onToggleWishlist}
              />
            ))}
          </div>
        )}
      </div>

      {onOpenProjectInquiry && (
        <section className="max-w-[1600px] mx-auto px-4 pt-6 md:pt-8">
          <div className="bg-white/80 backdrop-blur-xl backdrop-saturate-150 border border-slate-200/80 rounded-2xl p-6 md:p-10 shadow-sm flex flex-col md:flex-row md:items-center md:justify-between gap-6">
            <div className="max-w-2xl">
              <div className="text-xs font-semibold text-blue-700 mb-2">
                Custom College Projects · Ready-Made &amp; Delivered
              </div>
              <h2 className="text-2xl md:text-3xl font-bold text-slate-900 tracking-tight leading-snug">
                Have your own project plan or idea?
              </h2>
              <p className="text-sm md:text-base text-slate-600 mt-2 leading-relaxed">
                Share your requirements, preferred components, and submission timeline. We review every brief, help finalize the hardware plan, and deliver ready-made college projects and electronics directly to you.
              </p>
            </div>
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={onOpenProjectInquiry}
                className="h-11 px-6 rounded-lg bg-slate-900 hover:bg-slate-800 active:scale-[0.98] text-white text-sm font-semibold transition-all duration-150 shadow-sm whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
              >
                Describe Your Project
              </button>
              <Link
                to="/ideas"
                className="h-11 px-5 rounded-lg bg-white/90 hover:bg-white active:scale-[0.98] text-slate-800 border border-slate-300 text-sm font-semibold transition-all duration-150 flex items-center justify-center whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
              >
                Browse Project Ideas
              </Link>
            </div>
          </div>
        </section>
      )}
    </div>
  );
};

export const WishlistPage: React.FC<{
  products: Product[];
  wishlist: string[];
  reviewRatings?: Record<string, ProductRatingSummary>;
  onAddToCart: (p: Product) => void;
  onBuyNow: (p: Product) => void;
  onViewProduct: (p: Product) => void;
  onToggleWishlist: (p: Product) => void;
}> = ({ products, wishlist, reviewRatings, onAddToCart, onBuyNow, onViewProduct, onToggleWishlist }) => {
  const wishlistedProducts = products.filter(p => wishlist.includes(p.id));

  return (
    <div className="max-w-[1600px] mx-auto px-4 py-8">
      <h1 className="text-2xl md:text-3xl font-bold mb-8 text-gray-900 flex items-center gap-3">
        <HeartIcon filled />
        My Wishlist
      </h1>
      {wishlistedProducts.length === 0 ? (
        <div className="text-center py-20 bg-white rounded-2xl border border-dashed border-gray-200">
          <p className="text-gray-500 mb-6 text-lg">Your wishlist is empty.</p>
          <Link to="/" className="btn-primary">Explore Products</Link>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 md:gap-6">
          {wishlistedProducts.map(p => (
            <ProductCard
              key={p.id}
              product={p}
              isWishlisted={true}
              ratingSummary={reviewRatings?.[p.id]}
              onAddToCart={onAddToCart}
              onBuyNow={onBuyNow}
              onView={onViewProduct}
              onToggleWishlist={onToggleWishlist}
            />
          ))}
        </div>
      )}
    </div>
  );
};

export const ProductDetailPage: React.FC<{
  allProducts: Product[];
  wishlist: string[];
  user?: User | null;
  orders?: Order[];
  reviewRatings?: Record<string, ProductRatingSummary>;
  onReviewStatsChange?: (productId: string, summary: ProductRatingSummary) => void;
  onNotify?: (message: string, type: 'success' | 'error') => void;
  onAddToCart: (p: Product) => void;
  onBuyNow: (p: Product) => void;
  onViewProduct: (p: Product) => void;
  onToggleWishlist: (p: Product) => void;
}> = ({
  allProducts,
  wishlist,
  user = null,
  orders = [],
  reviewRatings,
  onReviewStatsChange,
  onNotify,
  onAddToCart,
  onBuyNow,
  onViewProduct,
  onToggleWishlist,
}) => {
  const { id } = useParams<{ id: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const [selectedImageIndex, setSelectedImageIndex] = useState(0);
  const [isFullScreen, setIsFullScreen] = useState(false);
  const [isZoomed, setIsZoomed] = useState(false);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [loadingReviews, setLoadingReviews] = useState(false);
  const [reviewsError, setReviewsError] = useState<string | null>(null);
  const [autoOpenReview, setAutoOpenReview] = useState(false);
  
  const product = allProducts.find(p => p.id === id);
  const isWishlisted = product ? wishlist.includes(product.id) : false;

  const verifiedOrderId = useMemo(() => {
    if (!user || !product) return null;
    const match = orders
      .filter(
        (o) =>
          o.userId === user.id &&
          o.status !== 'Cancelled' &&
          o.items.some((item) => item.id === product.id)
      )
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())[0];
    return match ? match.id : null;
  }, [orders, user, product]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
    setSelectedImageIndex(0);
    setIsFullScreen(false);
    setIsZoomed(false);
  }, [id]);

  useEffect(() => {
    if (searchParams.get('review') === '1') {
      setAutoOpenReview(true);
      const next = new URLSearchParams(searchParams);
      next.delete('review');
      setSearchParams(next, { replace: true });
      window.setTimeout(() => {
        document.getElementById('customer-reviews')?.scrollIntoView({ behavior: 'smooth' });
      }, 180);
    }
  }, [searchParams, setSearchParams]);

  useEffect(() => {
    if (!product) return;
    let active = true;
    setLoadingReviews(true);
    setReviewsError(null);
    dataService
      .getProductReviews(product.id)
      .then((list) => {
        if (!active) return;
        setReviews(list);
        if (onReviewStatsChange) {
          const count = list.length;
          const average = count > 0 ? Number((list.reduce((s, r) => s + r.rating, 0) / count).toFixed(1)) : 0;
          onReviewStatsChange(product.id, { average, count });
        }
      })
      .catch((err) => {
        if (!active) return;
        console.warn('Could not load product reviews:', err);
        setReviews([]);
        setReviewsError('Customer reviews could not be loaded right now (please ensure updated Firestore rules are deployed).');
      })
      .finally(() => {
        if (active) setLoadingReviews(false);
      });
    return () => {
      active = false;
    };
  }, [product?.id]);

  const handleReviewSaved = (saved: Review) => {
    setReviews((prev) => {
      const exists = prev.some((r) => r.id === saved.id);
      const next = exists ? prev.map((r) => (r.id === saved.id ? saved : r)) : [saved, ...prev];
      next.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
      if (product && onReviewStatsChange) {
        const count = next.length;
        const average = count > 0 ? Number((next.reduce((s, r) => s + r.rating, 0) / count).toFixed(1)) : 0;
        onReviewStatsChange(product.id, { average, count });
      }
      return next;
    });
  };

  const handleReviewDeleted = (reviewId: string) => {
    setReviews((prev) => {
      const next = prev.filter((r) => r.id !== reviewId);
      if (product && onReviewStatsChange) {
        const count = next.length;
        const average = count > 0 ? Number((next.reduce((s, r) => s + r.rating, 0) / count).toFixed(1)) : 0;
        onReviewStatsChange(product.id, { average, count });
      }
      return next;
    });
  };

  const liveRatingSummary: ProductRatingSummary = useMemo(() => {
    if (reviews.length > 0) {
      const sum = reviews.reduce((acc, r) => acc + r.rating, 0);
      return { average: Number((sum / reviews.length).toFixed(1)), count: reviews.length };
    }
    if (product && !loadingReviews && !reviewsError) {
      return { average: 0, count: 0 };
    }
    return product && reviewRatings?.[product.id] ? reviewRatings[product.id] : { average: 0, count: 0 };
  }, [reviews, product, loadingReviews, reviewsError, reviewRatings]);

  if (!product) return <div className="p-10 text-center">Product not found. <Link to="/" className="text-blue-500 underline">Go Home</Link></div>;

  const relatedProducts = allProducts
      .filter(p => p.category === product.category && p.id !== product.id)
      .slice(0, 4);

  const nextImage = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    setSelectedImageIndex((prev) => (prev + 1) % product.images.length);
    setIsZoomed(false);
  };
  const prevImage = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    setSelectedImageIndex((prev) => (prev - 1 + product.images.length) % product.images.length);
    setIsZoomed(false);
  };

  const toggleZoom = (e: React.MouseEvent) => {
    e.stopPropagation();
    setIsZoomed(!isZoomed);
  };

  return (
    <div className="max-w-[1600px] mx-auto px-4 py-4 md:py-8">
      <div className="bg-white rounded-2xl shadow-lg border border-gray-100 overflow-hidden mb-12">
        <div className="grid md:grid-cols-2">
          
          <div className="bg-gray-50 p-6 md:p-8 flex flex-col items-center relative group">
            <button 
              onClick={() => onToggleWishlist(product)}
              className="absolute top-4 right-4 z-10 p-3 bg-white/90 backdrop-blur rounded-full shadow-md hover:bg-white transition-all transform active:scale-90"
            >
              <HeartIcon filled={isWishlisted} />
            </button>
            {product.images.length > 1 && (
               <>
                 <button 
                   onClick={prevImage}
                   className="absolute left-4 top-1/2 -translate-y-1/2 bg-white/80 hover:bg-white text-gray-800 p-2 rounded-full shadow-md z-10 opacity-0 group-hover:opacity-100 transition-opacity"
                 >
                   <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-5 h-5">
                     <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 19.5L8.25 12l7.5-7.5" />
                   </svg>
                 </button>
                 <button 
                   onClick={nextImage}
                   className="absolute right-4 top-1/2 -translate-y-1/2 bg-white/80 hover:bg-white text-gray-800 p-2 rounded-full shadow-md z-10 opacity-0 group-hover:opacity-100 transition-opacity"
                 >
                   <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-5 h-5">
                     <path strokeLinecap="round" strokeLinejoin="round" d="M8.25 4.5l7.5 7.5-7.5 7.5" />
                   </svg>
                 </button>
               </>
            )}

            <div 
              className="w-full h-64 md:h-96 flex items-center justify-center mb-6 relative cursor-zoom-in" 
              onClick={() => setIsFullScreen(true)}
            >
              <img 
                key={selectedImageIndex}
                src={product.images[selectedImageIndex]} 
                alt={product.name} 
                referrerPolicy="no-referrer"
                className="max-w-full max-h-full object-contain drop-shadow-lg animate-fade-in" 
              />
              <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity bg-black/5 pointer-events-none rounded-lg">
                 <span className="bg-white/80 text-black text-xs font-bold px-3 py-1.5 rounded-full shadow-sm">Click to Expand</span>
              </div>
            </div>
            
            {product.images.length > 1 && (
              <div className="flex gap-3 overflow-x-auto no-scrollbar scroll-smooth w-full justify-center px-4">
                {product.images.map((img, idx) => (
                  <button
                    key={idx}
                    onClick={() => setSelectedImageIndex(idx)}
                    className={`w-14 h-14 md:w-16 md:h-16 flex-shrink-0 rounded-lg border-2 overflow-hidden transition-all ${
                      selectedImageIndex === idx 
                        ? 'border-blue-600 ring-2 ring-blue-100' 
                        : 'border-gray-200 hover:border-blue-400 opacity-70 hover:opacity-100'
                    }`}
                  >
                    <img src={img} alt={`View ${idx}`} referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="p-6 md:p-10 flex flex-col justify-center">
            <div className="mb-4 flex items-center justify-between">
              <span className="bg-blue-100 text-blue-800 text-xs font-bold px-3 py-1 rounded-full uppercase tracking-wide">
                {product.category}
              </span>
              <RealStarRating
                rating={liveRatingSummary.average}
                count={liveRatingSummary.count}
                size="md"
                onClick={() => document.getElementById('customer-reviews')?.scrollIntoView({ behavior: 'smooth' })}
              />
            </div>
            <h1 className="text-2xl md:text-4xl font-extrabold text-gray-900 mb-4 leading-tight">{product.name}</h1>
            <p className="text-gray-600 mb-6 md:mb-8 text-base md:text-lg leading-relaxed">{product.description}</p>
            <div className="mb-8">
              <h3 className="font-bold text-gray-900 mb-3 text-sm uppercase tracking-wide">Specifications</h3>
              <ul className="space-y-2">
                {product.specs.map((spec, i) => (
                  <li key={i} className="flex items-center text-gray-600 text-sm md:text-base">
                    <span className="w-2 h-2 bg-blue-500 rounded-full mr-3"></span>
                    {spec}
                  </li>
                ))}
              </ul>
            </div>
            <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between pt-6 md:pt-8 border-t border-gray-100 gap-6">
              <div>
                  <span className="text-3xl md:text-4xl font-bold text-slate-900">₹{product.price}</span>
              </div>
              <div className="flex gap-3">
                <button onClick={() => { onAddToCart(product); }} className="flex-1 bg-white border-2 border-slate-900 text-slate-900 px-6 py-3 rounded-xl font-bold hover:bg-slate-50 transition-all active:scale-95 whitespace-nowrap">
                  Add to Cart
                </button>
                <button onClick={() => { onBuyNow(product); }} className="flex-1 bg-yellow-400 text-blue-900 px-8 py-3 rounded-xl font-bold hover:bg-yellow-500 transition-all active:scale-95 shadow-lg whitespace-nowrap">
                  Buy Now
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
      
      <ProductReviewsSection
        product={product}
        user={user}
        verifiedOrderId={verifiedOrderId}
        reviews={reviews}
        loading={loadingReviews}
        loadError={reviewsError}
        autoOpenComposer={autoOpenReview}
        onAutoOpenConsumed={() => setAutoOpenReview(false)}
        onReviewSaved={handleReviewSaved}
        onReviewDeleted={handleReviewDeleted}
        onNotify={onNotify}
      />
      
      {relatedProducts.length > 0 && (
        <div className="animate-fade-in">
          <h2 className="text-xl md:text-2xl font-bold text-gray-900 mb-6 flex items-center gap-2">
            You might also like
            <div className="h-px bg-gray-200 flex-grow ml-4"></div>
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-4 gap-4 md:gap-6">
            {relatedProducts.map(p => (
              <ProductCard 
                key={p.id} 
                product={p} 
                isWishlisted={wishlist.includes(p.id)}
                ratingSummary={reviewRatings?.[p.id]}
                onAddToCart={onAddToCart} 
                onBuyNow={onBuyNow} 
                onView={onViewProduct} 
                onToggleWishlist={onToggleWishlist}
              />
            ))}
          </div>
        </div>
      )}
      {isFullScreen && (
        <div 
          className="fixed inset-0 z-[100] bg-black/95 backdrop-blur-md flex items-center justify-center animate-fade-in" 
          onClick={() => { setIsFullScreen(false); setIsZoomed(false); }}
        >
           <button className="absolute top-6 right-6 text-white/70 hover:text-white z-50 p-2 bg-white/10 hover:bg-white/20 rounded-full transition" onClick={() => setIsFullScreen(false)}>
             <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-6 h-6"><path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" /></svg>
           </button>
           {product.images.length > 1 && (
              <button className="absolute left-4 md:left-8 text-white/70 hover:text-white p-3 bg-white/10 hover:bg-white/20 rounded-full transition z-50" onClick={prevImage}>
                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-8 h-8"><path strokeLinecap="round" strokeLinejoin="round" d="M15.75 19.5L8.25 12l7.5-7.5" /></svg>
              </button>
           )}
           <div 
             className={`relative w-full h-full flex items-center justify-center p-4 md:p-12 overflow-hidden ${isZoomed ? 'cursor-zoom-out' : 'cursor-zoom-in'}`}
             onClick={toggleZoom}
           >
             <img 
               key={selectedImageIndex} 
               src={product.images[selectedImageIndex]} 
               alt="Full screen view" 
               referrerPolicy="no-referrer"
               className={`max-w-full max-h-full object-contain shadow-2xl animate-fade-in transition-transform duration-300 ${isZoomed ? 'scale-[2.5]' : 'scale-100'}`} 
             />
           </div>
           {product.images.length > 1 && (
              <button className="absolute right-4 md:right-8 text-white/70 hover:text-white p-3 bg-white/10 hover:bg-white/20 rounded-full transition z-50" onClick={nextImage}>
                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-8 h-8"><path strokeLinecap="round" strokeLinejoin="round" d="M8.25 4.5l7.5 7.5-7.5 7.5" /></svg>
              </button>
           )}
        </div>
      )}
    </div>
  );
};

export const IdeasPage: React.FC = () => {
  const [domain, setDomain] = useState('Home Automation');
  const [theme, setTheme] = useState('Smart');
  const [context, setContext] = useState('');
  const [ideas, setIdeas] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [selectedIdea, setSelectedIdea] = useState<string | null>(null);
  const [ideaDetail, setIdeaDetail] = useState<string>('');
  const [detailError, setDetailError] = useState<string | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setIdeas([]);
    setSelectedIdea(null);
    setIdeaDetail('');
    setDetailError(null);
    try {
      const results = await geminiService.generateIdeaTitles(domain, theme, context);
      setIdeas(results);
    } catch (err) {
      console.error(err);
      setError(err instanceof Error ? err.message : 'Failed to generate ideas. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleSelectIdea = async (idea: string) => {
    setSelectedIdea(idea);
    setLoadingDetail(true);
    setDetailError(null);
    setIdeaDetail('');
    try {
      const detail = await geminiService.generateProjectDetail(idea);
      setIdeaDetail(detail);
    } catch (err) {
      console.error(err);
      setDetailError(err instanceof Error ? err.message : 'Failed to load details.');
    } finally {
      setLoadingDetail(false);
    }
  };

  return (
    <div className="max-w-[1600px] mx-auto px-4 py-8">
      <div className="max-w-4xl mx-auto">
        <h1 className="text-3xl font-bold text-gray-900 mb-2">AI Project Idea Generator</h1>
        <p className="text-gray-500 mb-8">Stuck on what to build? Let Gemini AI brainstorm for you.</p>

        <form onSubmit={handleGenerate} className="bg-white p-8 rounded-xl shadow-lg border border-gray-200 mb-8">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-6">
                <div>
                    <label className="block text-sm font-bold text-gray-700 mb-2">Domain</label>
                    <select className="input-primary w-full" value={domain} onChange={e => setDomain(e.target.value)}>
                        <option>IoT</option>
                        <option>Robotics</option>
                        <option>Home Automation</option>
                        <option>Healthcare</option>
                        <option>Agriculture</option>
                        <option>Wearables</option>
                        <option>Security</option>
                    </select>
                </div>
                <div>
                    <label className="block text-sm font-bold text-gray-700 mb-2">Theme</label>
                    <input className="input-primary w-full" value={theme} onChange={e => setTheme(e.target.value)} placeholder="e.g. Low Cost, Solar" />
                </div>
                <div>
                    <label className="block text-sm font-bold text-gray-700 mb-2">Context (Optional)</label>
                    <input className="input-primary w-full" value={context} onChange={e => setContext(e.target.value)} placeholder="e.g. Using Arduino" />
                </div>
            </div>
            <button type="submit" disabled={loading} className="w-full bg-slate-900 text-white font-bold py-4 rounded-xl hover:bg-slate-800 transition disabled:opacity-50 shadow-md">
                {loading ? 'Generating Ideas...' : 'Generate Ideas'}
            </button>
        </form>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            <div>
                <h3 className="font-bold text-gray-800 mb-4">Generated Ideas</h3>
                {error ? (
                    <div className="p-4 rounded-xl border border-red-200 bg-red-50 text-red-700 text-sm">
                        {error}
                    </div>
                ) : ideas.length > 0 ? (
                    <div className="space-y-3">
                        {ideas.map((idea, idx) => (
                            <div 
                                key={idx} 
                                onClick={() => handleSelectIdea(idea)}
                                className={`p-4 rounded-xl border cursor-pointer transition shadow-sm ${selectedIdea === idea ? 'bg-blue-50 border-blue-500 ring-1 ring-blue-500' : 'bg-white border-gray-200 hover:border-blue-300'}`}
                            >
                                <div className="font-medium text-gray-800">{idea}</div>
                            </div>
                        ))}
                    </div>
                ) : (
                    <div className="text-gray-400 italic text-center py-10 bg-white rounded-xl shadow-sm border border-dashed">
                        Click Generate to see ideas here.
                    </div>
                )}
            </div>
            <div>
                 <h3 className="font-bold text-gray-800 mb-4">Project Details</h3>
                 <div className="bg-white p-6 rounded-xl shadow-lg border border-gray-200 min-h-[300px]">
                    {loadingDetail ? (
                        <div className="flex items-center justify-center h-full text-gray-500">Thinking...</div>
                    ) : detailError ? (
                        <div className="p-4 rounded-lg border border-red-200 bg-red-50 text-red-700 text-sm">
                            {detailError}
                        </div>
                    ) : selectedIdea ? (
                        <div className="prose prose-sm max-w-none text-gray-700">
                            <h2 className="text-xl font-bold mb-4 text-slate-900">{selectedIdea}</h2>
                            <div dangerouslySetInnerHTML={{ __html: ideaDetail }} />
                        </div>
                    ) : (
                        <div className="flex items-center justify-center h-full text-gray-400">
                            Select an idea to view details.
                        </div>
                    )}
                 </div>
            </div>
        </div>
      </div>
    </div>
  );
};

function isInAppBrowser(): boolean {
   if (typeof navigator === 'undefined') return false;
   const ua = navigator.userAgent || '';
   return /FBAN|FBAV|Instagram|WhatsApp|Line\/|MicroMessenger|Twitter|Snapchat|; wv\)|\bwv\b/i.test(ua);
}

function isStandaloneWindow(): boolean {
   try {
      return window.self === window.top;
   } catch {
      return false;
   }
}

function formatAuthError(err: unknown): { message: string; canOfferRedirect: boolean } {
   const code =
      typeof err === 'object' && err !== null && 'code' in err
         ? String((err as { code?: unknown }).code || '')
         : '';

   switch (code) {
      case 'auth/invalid-credential':
      case 'auth/wrong-password':
      case 'auth/user-not-found':
         return {
            message: 'Incorrect email or password. Please check your details or use Forgot password.',
            canOfferRedirect: false,
         };
      case 'auth/email-already-in-use':
         return {
            message: 'An account with this email already exists. Switch to Sign In instead.',
            canOfferRedirect: false,
         };
      case 'auth/invalid-email':
         return {
            message: 'Please enter a valid email address.',
            canOfferRedirect: false,
         };
      case 'auth/weak-password':
         return {
            message: 'Password must be at least 6 characters long.',
            canOfferRedirect: false,
         };
      case 'auth/too-many-requests':
         return {
            message: 'Too many attempts. Please wait a minute and try again.',
            canOfferRedirect: false,
         };
      case 'auth/operation-not-allowed':
         return {
            message: 'Email/Password sign-in is not enabled yet in Firebase Console. Enable it under Authentication → Sign-in method, or use Google Sign-In.',
            canOfferRedirect: false,
         };
      case 'auth/popup-blocked':
         return {
            message: 'Sign-in popup was blocked by your browser. Allow popups for this site or try Redirect Sign-In below.',
            canOfferRedirect: true,
         };
      case 'auth/popup-closed-by-user':
      case 'auth/cancelled-popup-request':
         return {
            message: 'Sign-in was cancelled before finishing. Please try again.',
            canOfferRedirect: false,
         };
      case 'auth/operation-not-supported-in-this-environment':
         return {
            message: 'Popup sign-in is not supported in this browser. Open this link in Chrome or Safari, or try Redirect Sign-In below.',
            canOfferRedirect: true,
         };
      case 'auth/unauthorized-domain': {
         const host = typeof window !== 'undefined' ? window.location.hostname : 'this domain';
         return {
            message: `Google Sign-In is not enabled for ${host} yet. Add this domain under Firebase Console → Authentication → Settings → Authorized domains, or sign in with Email & Password above.`,
            canOfferRedirect: false,
         };
      }
      case 'auth/network-request-failed':
         return {
            message: 'Network error during sign-in. Check your internet connection and try again.',
            canOfferRedirect: false,
         };
      case 'auth/internal-error':
         return {
            message: 'Google Sign-In could not complete in this browser window. Try opening the link directly in Chrome or Safari.',
            canOfferRedirect: true,
         };
      default:
         return {
            message: err instanceof Error ? err.message : 'Sign-in failed. Please try again.',
            canOfferRedirect: false,
         };
   }
}

export interface AuthPageProps {
   initialMode?: 'signin' | 'signup';
   onGoogleSignIn: () => Promise<void>;
   onGoogleRedirectSignIn?: () => Promise<void>;
   onEmailSignIn: (email: string, password: string) => Promise<void>;
   onEmailSignUp: (name: string, email: string, password: string, phone: string) => Promise<void>;
   onPasswordReset: (email: string) => Promise<void>;
}

export const LoginPage: React.FC<AuthPageProps> = ({
   initialMode = 'signin',
   onGoogleSignIn,
   onGoogleRedirectSignIn,
   onEmailSignIn,
   onEmailSignUp,
   onPasswordReset,
}) => {
   const [mode, setMode] = useState<'signin' | 'signup'>(initialMode);
   const [name, setName] = useState('');
   const [phone, setPhone] = useState('');
   const [phoneTouched, setPhoneTouched] = useState(false);
   const [email, setEmail] = useState('');
   const [password, setPassword] = useState('');
   const [showPassword, setShowPassword] = useState(false);
   const [loading, setLoading] = useState(false);
   const [error, setError] = useState<string | null>(null);
   const [info, setInfo] = useState<string | null>(null);
   const [showRedirectFallback, setShowRedirectFallback] = useState(false);
   const inApp = useMemo(() => isInAppBrowser(), []);
   const standalone = useMemo(() => isStandaloneWindow(), []);

   const phoneCheck = useMemo(() => validateIndianMobile(phone), [phone]);

   const switchMode = (next: 'signin' | 'signup') => {
      setMode(next);
      setError(null);
      setInfo(null);
      setPhoneTouched(false);
   };

   const handleEmailSubmit = async (e: React.FormEvent) => {
      e.preventDefault();
      setError(null);
      setInfo(null);
      const trimmedEmail = email.trim();

      if (mode === 'signin' && trimmedEmail && !trimmedEmail.includes('@')) {
         const asPhone = validateIndianMobile(trimmedEmail);
         if (!asPhone.valid) {
            setError(asPhone.error || 'Please enter a valid email address.');
         } else {
            setError('Please sign in with your registered email address (mobile numbers are saved on your profile during Create Account).');
         }
         return;
      }

      if (!trimmedEmail || !password) {
         setError('Please enter your email and password.');
         return;
      }
      if (mode === 'signup') {
         if (!name.trim()) {
            setError('Please enter your full name.');
            return;
         }
         setPhoneTouched(true);
         const validatedPhone = validateIndianMobile(phone);
         if (!validatedPhone.valid) {
            setError(validatedPhone.error || 'Please enter a valid 10-digit Indian mobile number.');
            return;
         }
         if (password.length < 6) {
            setError('Password must be at least 6 characters long.');
            return;
         }
         setLoading(true);
         try {
            await onEmailSignUp(name.trim(), trimmedEmail, password, validatedPhone.normalized);
         } catch (err) {
            console.error(err);
            setError(formatAuthError(err).message);
         } finally {
            setLoading(false);
         }
         return;
      }
      setLoading(true);
      try {
         await onEmailSignIn(trimmedEmail, password);
      } catch (err) {
         console.error(err);
         setError(formatAuthError(err).message);
      } finally {
         setLoading(false);
      }
   };

   const handleForgotPassword = async () => {
      setError(null);
      setInfo(null);
      const trimmedEmail = email.trim();
      if (!trimmedEmail) {
         setError('Enter your email address above, then tap Forgot password.');
         return;
      }
      setLoading(true);
      try {
         await onPasswordReset(trimmedEmail);
         setInfo(`Password reset link sent to ${trimmedEmail}. Check your inbox and spam folder.`);
      } catch (err) {
         console.error(err);
         setError(formatAuthError(err).message);
      } finally {
         setLoading(false);
      }
   };

   const handleGoogleClick = async () => {
      setLoading(true);
      setError(null);
      setInfo(null);
      try {
         await onGoogleSignIn();
      } catch (err) {
         const code = (err as { code?: string } | null)?.code;
         if (code === 'auth/unauthorized-domain' || code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
            console.warn('Google sign-in stopped:', code);
         } else {
            console.error(err);
         }
         const formatted = formatAuthError(err);
         setError(formatted.message);
         if (formatted.canOfferRedirect && standalone && onGoogleRedirectSignIn) {
            setShowRedirectFallback(true);
         }
      } finally {
         setLoading(false);
      }
   };

   const handleRedirectSignIn = async () => {
      if (!onGoogleRedirectSignIn) return;
      setLoading(true);
      setError(null);
      try {
         await onGoogleRedirectSignIn();
      } catch (err) {
         const code = (err as { code?: string } | null)?.code;
         if (code === 'auth/unauthorized-domain' || code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
            console.warn('Redirect sign-in stopped:', code);
         } else {
            console.error(err);
         }
         setError(formatAuthError(err).message);
         setLoading(false);
      }
   };

   return (
      <div className="min-h-[75vh] flex items-center justify-center px-4 py-10">
         <div className="bg-white w-full max-w-md p-6 sm:p-8 rounded-2xl shadow-xl border border-gray-100">
            <div className="text-center mb-6">
               <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 mb-1.5">
                  {mode === 'signin' ? 'Welcome back' : 'Create your account'}
               </h2>
               <p className="text-sm text-gray-500">
                  {mode === 'signin'
                     ? 'Sign in to place orders, track deliveries, and manage your wishlist.'
                     : 'Join Still Searching with your email or Google account.'}
               </p>
            </div>

            <div className="grid grid-cols-2 bg-slate-100 p-1 rounded-xl mb-6">
               <button
                  type="button"
                  onClick={() => switchMode('signin')}
                  className={`py-2 rounded-lg text-sm font-bold transition ${
                     mode === 'signin' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800'
                  }`}
               >
                  Sign In
               </button>
               <button
                  type="button"
                  onClick={() => switchMode('signup')}
                  className={`py-2 rounded-lg text-sm font-bold transition ${
                     mode === 'signup' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800'
                  }`}
               >
                  Create Account
               </button>
            </div>

            {inApp && (
               <div className="mb-4 p-3 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-xs">
                  You appear to be using an in-app browser. For Google Sign-In, open this link in Chrome or Safari—or sign in with Email &amp; Password below.
               </div>
            )}

            {error && (
               <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">
                  {error}
               </div>
            )}

            {info && (
               <div className="mb-4 p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm">
                  {info}
               </div>
            )}

            <form onSubmit={handleEmailSubmit} className="space-y-4">
               {mode === 'signup' && (
                  <>
                     <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1.5" htmlFor="auth-name">
                           Full Name
                        </label>
                        <input
                           id="auth-name"
                           type="text"
                           autoComplete="name"
                           value={name}
                           onChange={(e) => setName(e.target.value)}
                           placeholder="e.g. Rahul Patil"
                           maxLength={120}
                           className="input-primary"
                           required
                        />
                     </div>

                     <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1.5" htmlFor="auth-phone">
                           Indian Mobile Number
                        </label>
                        <div className="flex items-stretch">
                           <span className="inline-flex items-center px-3 rounded-l-lg border border-r-0 border-slate-300 bg-slate-50 text-sm font-bold text-slate-700 select-none shrink-0">
                              +91
                           </span>
                           <input
                              id="auth-phone"
                              type="tel"
                              inputMode="tel"
                              autoComplete="tel-national"
                              value={phone}
                              onChange={(e) => {
                                 setPhone(e.target.value);
                                 if (!phoneTouched && e.target.value.length >= 10) setPhoneTouched(true);
                              }}
                              onBlur={() => setPhoneTouched(true)}
                              placeholder="98765 43210"
                              maxLength={18}
                              aria-invalid={phoneTouched && !phoneCheck.valid}
                              className={`input-primary !rounded-l-none ${
                                 phoneTouched && phone.trim()
                                    ? phoneCheck.valid
                                       ? '!border-emerald-500 focus:!border-emerald-600 focus:!shadow-[0_0_0_3px_rgba(16,185,129,0.15)]'
                                       : '!border-red-400 focus:!border-red-500 focus:!shadow-[0_0_0_3px_rgba(239,68,68,0.15)]'
                                    : ''
                              }`}
                              required
                           />
                        </div>
                        {phoneTouched && phone.trim() ? (
                           phoneCheck.valid ? (
                              <p className="mt-1.5 text-xs font-medium text-emerald-700">
                                 Valid Indian mobile number ({phoneCheck.normalized})
                              </p>
                           ) : (
                              <p className="mt-1.5 text-xs font-medium text-red-600">
                                 {phoneCheck.error}
                              </p>
                           )
                        ) : (
                           <p className="mt-1.5 text-[11px] text-slate-400">
                              10-digit mobile number starting with 6, 7, 8, or 9.
                           </p>
                        )}
                     </div>
                  </>
               )}

               <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5" htmlFor="auth-email">
                     Email Address
                  </label>
                  <input
                     id="auth-email"
                     type="email"
                     autoComplete="email"
                     value={email}
                     onChange={(e) => setEmail(e.target.value)}
                     placeholder="you@example.com"
                     maxLength={200}
                     className="input-primary"
                     required
                  />
               </div>

               <div>
                  <div className="flex items-center justify-between mb-1.5">
                     <label className="block text-xs font-bold text-slate-700" htmlFor="auth-password">
                        Password
                     </label>
                     {mode === 'signin' && (
                        <button
                           type="button"
                           onClick={handleForgotPassword}
                           disabled={loading}
                           className="text-xs font-semibold text-blue-600 hover:text-blue-700"
                        >
                           Forgot password?
                        </button>
                     )}
                  </div>
                  <div className="relative">
                     <input
                        id="auth-password"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder={mode === 'signup' ? 'At least 6 characters' : 'Enter your password'}
                        className="input-primary pr-16"
                        required
                     />
                     <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-slate-500 hover:text-slate-800"
                     >
                        {showPassword ? 'Hide' : 'Show'}
                     </button>
                  </div>
               </div>

               <button
                  type="submit"
                  disabled={loading}
                  className="w-full bg-blue-600 text-white font-bold py-3 px-6 rounded-xl hover:bg-blue-700 transition shadow-md active:scale-[0.99] disabled:opacity-50"
               >
                  {loading
                     ? mode === 'signup'
                        ? 'Creating account...'
                        : 'Signing in...'
                     : mode === 'signup'
                        ? 'Create Account'
                        : 'Sign In with Email'}
               </button>
            </form>

            <div className="relative my-5">
               <div className="absolute inset-0 flex items-center">
                  <div className="w-full border-t border-gray-200" />
               </div>
               <div className="relative flex justify-center text-xs">
                  <span className="bg-white px-3 text-gray-400 font-semibold uppercase tracking-wider">or</span>
               </div>
            </div>

            <button
               type="button"
               onClick={handleGoogleClick}
               disabled={loading}
               className="w-full bg-slate-900 text-white font-bold py-3 px-6 rounded-xl hover:bg-slate-800 transition shadow-md active:scale-[0.99] disabled:opacity-50 flex items-center justify-center gap-3"
            >
               <svg className="w-5 h-5" viewBox="0 0 24 24" aria-hidden="true">
                  <path fill="#EA4335" d="M12 10.2v3.9h5.5c-.2 1.3-1.5 3.9-5.5 3.9-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.9 1.5l2.6-2.5C16.8 3.4 14.6 2.5 12 2.5 6.8 2.5 2.5 6.8 2.5 12s4.3 9.5 9.5 9.5c5.5 0 9.1-3.9 9.1-9.3 0-.6-.1-1.1-.2-1.6H12z" />
               </svg>
               Continue with Google
            </button>

            {showRedirectFallback && onGoogleRedirectSignIn && (
               <button
                  type="button"
                  onClick={handleRedirectSignIn}
                  disabled={loading}
                  className="mt-3 w-full bg-white text-slate-800 border border-slate-300 font-semibold py-2.5 px-6 rounded-xl hover:bg-slate-50 transition text-sm disabled:opacity-50"
               >
                  Try Redirect Sign-In
               </button>
            )}

            <p className="text-xs text-gray-400 text-center mt-5">
               Store administrators receive access automatically after signing in with a verified admin account.
            </p>
         </div>
      </div>
   );
};

export const RegisterPage: React.FC<Omit<AuthPageProps, 'initialMode'>> = (props) => (
   <LoginPage {...props} initialMode="signup" />
);

export const CheckoutPage: React.FC<{ 
  cart: CartItem[], 
  user: User, 
  onPlaceOrder: (d: any) => void,
  onUpdateUser: (u: User) => void
}> = ({ cart, user, onPlaceOrder, onUpdateUser }) => {
  const [isEditingAddress, setIsEditingAddress] = useState(false);
  const [payment, setPayment] = useState('COD');
  
  // Initialize form state
  const [addrForm, setAddrForm] = useState<Address>({
      fullName: user.name, hostelBlock: user.hostelBlock || '', roomNumber: '', phone: user.phone || ''
  });

  // Sync form with user data when user changes
  useEffect(() => {
      if (user.address) {
          setAddrForm(user.address);
      } else {
          setAddrForm({
            fullName: user.name, 
            hostelBlock: user.hostelBlock || '', 
            roomNumber: '', 
            phone: user.phone || ''
          });
      }
  }, [user]);

  const [savingAddr, setSavingAddr] = useState(false);
  const [placingOrder, setPlacingOrder] = useState(false);
  const [addrError, setAddrError] = useState<string | null>(null);

  if (cart.length === 0) return <Navigate to="/" />;

  const handleSaveAddress = async (e: React.FormEvent) => {
      e.preventDefault();
      setAddrError(null);
      const phoneCheck = validateIndianMobile(addrForm.phone);
      if (!phoneCheck.valid) {
          setAddrError(phoneCheck.error || 'Please enter a valid 10-digit Indian mobile number.');
          return;
      }
      setSavingAddr(true);
      try {
          const normalizedForm: Address = {
            ...addrForm,
            fullName: addrForm.fullName.trim(),
            hostelBlock: addrForm.hostelBlock.trim(),
            roomNumber: addrForm.roomNumber.trim(),
            phone: phoneCheck.normalized,
          };
          const updatedUser = await dataService.saveUserAddress(user, normalizedForm);
          onUpdateUser(updatedUser);
          setIsEditingAddress(false);
      } catch (err) {
          console.error(err);
          setAddrError(
            err instanceof Error && err.message && !err.message.trim().startsWith('{')
              ? err.message
              : 'Failed to save delivery address. Please try again.'
          );
      } finally {
          setSavingAddr(false);
      }
  };

  const subtotal = cart.reduce((acc, item) => acc + (item.price * item.quantity), 0);
  const fees = cart.reduce((acc, item) => {
      if (payment === 'COD') return acc + ((item.codFee || 0) * item.quantity);
      if (payment === 'ONLINE') return acc + ((item.onlineFee || 0) * item.quantity);
      return acc;
  }, 0);
  const total = subtotal + fees;

  const handleSubmit = async (e: React.FormEvent) => {
      e.preventDefault();
      if (placingOrder) return;
      if (!user.address || isEditingAddress) {
          setAddrError("Please click 'Save & Use This Address' first.");
          return;
      }
      const phoneCheck = validateIndianMobile(user.address.phone);
      if (!phoneCheck.valid) {
          setIsEditingAddress(true);
          setAddrError(phoneCheck.error || 'Please update to a valid 10-digit Indian mobile number.');
          return;
      }

      setPlacingOrder(true);
      try {
          const formattedAddress = `${user.address.roomNumber}, ${user.address.hostelBlock}`;
          await onPlaceOrder({ address: formattedAddress, phone: phoneCheck.normalized, payment, fullAddress: { ...user.address, phone: phoneCheck.normalized } });
      } finally {
          setPlacingOrder(false);
      }
  };

  return (
    <div className="max-w-[1600px] mx-auto px-4 py-8">
      <h1 className="text-2xl md:text-3xl font-bold mb-8 text-gray-900">Checkout</h1>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
         <div className="md:col-span-2 space-y-6">
            
            {/* Address Section */}
            <div className="bg-white p-6 md:p-8 rounded-xl shadow-lg border border-gray-200">
               <div className="flex justify-between items-center mb-6">
                   <h3 className="text-lg font-bold flex items-center gap-3 text-slate-800">
                     <span className="bg-slate-900 text-white w-8 h-8 flex items-center justify-center rounded-full text-sm font-bold shadow-sm">1</span>
                     Delivery Address
                   </h3>
                   {user.address && !isEditingAddress && (
                       <button onClick={() => setIsEditingAddress(true)} className="text-blue-600 font-bold text-sm hover:underline">Change</button>
                   )}
               </div>
               
               {(!user.address || isEditingAddress) ? (
                   <form onSubmit={handleSaveAddress} className="animate-fade-in">
                       <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                           <div className="md:col-span-2">
                               <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Full Name</label>
                               <input required className="input-primary" value={addrForm.fullName} onChange={e => setAddrForm({...addrForm, fullName: e.target.value})} />
                           </div>
                           <div>
                               <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Hostel Block</label>
                               <input required className="input-primary" value={addrForm.hostelBlock} onChange={e => setAddrForm({...addrForm, hostelBlock: e.target.value})} placeholder="e.g. Block A" />
                           </div>
                           <div>
                               <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Room Number</label>
                               <input required className="input-primary" value={addrForm.roomNumber} onChange={e => setAddrForm({...addrForm, roomNumber: e.target.value})} placeholder="e.g. 101" />
                           </div>
                           <div className="md:col-span-2">
                               <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Indian Mobile Number</label>
                               <input required type="tel" inputMode="tel" maxLength={18} placeholder="+91 98765 43210" className="input-primary" value={addrForm.phone} onChange={e => setAddrForm({...addrForm, phone: e.target.value})} />
                           </div>
                       </div>
                       {addrError && <div className="mt-3 text-xs text-red-600 font-semibold">{addrError}</div>}
                       <button type="submit" disabled={savingAddr} className="mt-4 bg-slate-900 text-white px-6 py-2.5 rounded-lg font-bold text-sm hover:bg-slate-800 transition shadow-sm disabled:opacity-50">{savingAddr ? 'Saving...' : 'Save & Use This Address'}</button>
                   </form>
               ) : (
                   <div className="p-4 border-2 border-blue-100 bg-blue-50 rounded-xl">
                       <div className="font-bold text-gray-900">{user.address.fullName}</div>
                       <div className="text-sm text-gray-600 mt-1">{user.address.roomNumber}, {user.address.hostelBlock}</div>
                       <div className="text-sm text-gray-600">Phone: {user.address.phone}</div>
                   </div>
               )}
            </div>

            {/* Payment Section */}
            <div className="bg-white p-6 md:p-8 rounded-xl shadow-lg border border-gray-200">
               <h3 className="text-lg font-bold mb-6 flex items-center gap-3 text-slate-800">
                 <span className="bg-slate-900 text-white w-8 h-8 flex items-center justify-center rounded-full text-sm font-bold shadow-sm">2</span>
                 Payment Method
               </h3>
               <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <label className={`border-2 rounded-xl p-4 cursor-pointer transition flex flex-col gap-3 ${payment === 'COD' ? 'border-blue-600 bg-blue-50' : 'border-gray-200 hover:border-blue-300 hover:bg-gray-50'}`}>
                      <div className="flex justify-between items-start">
                          <div className="font-bold text-gray-800 flex items-center gap-2">
                             <span className="text-xl">💵</span> COD
                          </div>
                          <input type="radio" name="payment" value="COD" checked={payment === 'COD'} onChange={e => setPayment(e.target.value)} className="accent-blue-600 w-5 h-5" />
                      </div>
                      <div className="text-xs text-gray-500 font-medium">Pay securely with cash when you receive your order.</div>
                  </label>
                  <label className={`border-2 rounded-xl p-4 cursor-pointer transition flex flex-col gap-3 ${payment === 'ONLINE' ? 'border-blue-600 bg-blue-50' : 'border-gray-200 hover:border-blue-300 hover:bg-gray-50'}`}>
                      <div className="flex justify-between items-start">
                          <div className="font-bold text-gray-800 flex items-center gap-2">
                             <span className="text-xl">💳</span> Online
                          </div>
                          <input type="radio" name="payment" value="ONLINE" checked={payment === 'ONLINE'} onChange={e => setPayment(e.target.value)} className="accent-blue-600 w-5 h-5" />
                      </div>
                      <div className="text-xs text-gray-500 font-medium">Pay via PhonePe, Google Pay, Paytm, or any UPI app.</div>
                  </label>
               </div>

               {payment === 'ONLINE' && (
                 <UpiPaymentCard
                   amount={total}
                   note={`Still Searching Order (${cart.reduce((acc, i) => acc + i.quantity, 0)} items)`}
                 />
               )}
            </div>
         </div>

         <div className="bg-white p-6 md:p-8 rounded-xl shadow-lg border border-gray-200 h-fit sticky top-24">
            <h3 className="text-lg font-bold mb-6 text-slate-900">Order Summary</h3>
            <div className="space-y-4 mb-6">
                {cart.map(item => (
                    <div key={item.id} className="flex justify-between text-sm">
                        <span className="text-gray-600 truncate max-w-[200px]">{item.name} <span className="text-gray-400">x{item.quantity}</span></span>
                        <span className="font-medium text-slate-900">₹{item.price * item.quantity}</span>
                    </div>
                ))}
            </div>
            <div className="border-t border-gray-100 pt-4 space-y-3 mb-8">
                <div className="flex justify-between text-gray-600">
                    <span>Subtotal</span>
                    <span>₹{subtotal}</span>
                </div>
                <div className="flex justify-between text-gray-600">
                    <span>Payment Fees ({payment})</span>
                    <span>{fees >= 0 ? '+' : ''}₹{fees}</span>
                </div>
                <div className="flex justify-between font-extrabold text-xl text-slate-900 pt-4 border-t border-gray-100">
                    <span>Total Amount</span>
                    <span>₹{total}</span>
                </div>
            </div>
            <button 
                onClick={handleSubmit}
                disabled={placingOrder}
                className={`w-full text-white py-4 rounded-xl font-bold transition shadow-lg active:scale-95 flex items-center justify-center gap-2 disabled:opacity-60 ${!user.address || isEditingAddress ? 'bg-gray-400 hover:bg-gray-500' : 'bg-slate-900 hover:bg-slate-800'}`}
            >
                <span>{placingOrder ? 'Placing Order...' : 'Place Order'}</span>
                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-5 h-5"><path strokeLinecap="round" strokeLinejoin="round" d="M13.5 4.5L21 12m0 0l-7.5 7.5M21 12H3" /></svg>
            </button>
            <p className="text-center text-xs text-gray-400 mt-4 flex items-center justify-center gap-1">
               <svg xmlns="http://www.w3.org/2000/svg" className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" /></svg>
               Safe & Secure Payment
            </p>
         </div>
      </div>
    </div>
  );
};

export const OrderSuccessPage: React.FC<{ orders?: Order[] }> = ({ orders = [] }) => {
    const { id } = useParams<{ id: string }>();
    const navigate = useNavigate();
    const order = orders.find((o) => o.id === id);

    return (
        <div className="fixed inset-0 bg-white z-[100] flex flex-col items-center justify-center p-6 text-center animate-fade-in overflow-y-auto">
            {/* Main Icon */}
            <div className="relative mb-8">
                <div className="w-28 h-28 bg-green-50 rounded-full flex items-center justify-center animate-pulse">
                    <div className="w-20 h-20 bg-green-500 rounded-full flex items-center justify-center shadow-lg transform transition-transform hover:scale-105 duration-300">
                        <svg xmlns="http://www.w3.org/2000/svg" className="w-12 h-12 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
                            <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                        </svg>
                    </div>
                </div>
            </div>

            {/* Content */}
            <h1 className="text-3xl font-bold text-green-600 mb-3 tracking-tight">
                Order Placed Successfully
            </h1>
            <p className="text-gray-500 max-w-sm mx-auto mb-8 text-base leading-relaxed">
                Our team will contact you if any further details are needed for your delivery.
            </p>

            {/* Buttons */}
            <div className="w-full max-w-xs space-y-3">
                <button 
                    onClick={() => navigate(`/order/${id}`)}
                    className="w-full bg-amber-400 hover:bg-amber-500 text-slate-900 py-3.5 rounded-lg font-bold text-base shadow-sm transition-all active:scale-95"
                >
                    {order && order.items.length > 0 ? 'View Order & Write a Review' : 'View Order'}
                </button>
                <button 
                    onClick={() => navigate('/orders')}
                    className="w-full bg-[#2bb2bb] hover:bg-[#249ba4] text-white py-3.5 rounded-lg font-bold text-base shadow-md transition-all active:scale-95"
                >
                    My Orders
                </button>
                <button 
                    onClick={() => navigate('/')}
                    className="w-full bg-white border-2 border-[#2bb2bb] text-[#2bb2bb] hover:bg-[#2bb2bb]/5 py-3.5 rounded-lg font-bold text-base transition-all active:scale-95"
                >
                    Continue Shopping
                </button>
            </div>

            {/* Order ID Helper */}
            <p className="mt-8 text-gray-400 text-xs">
                Order Ref: #{id?.slice(-6).toUpperCase()}
            </p>
        </div>
    );
};

export const OrderDetailPage: React.FC<{
  orders: Order[];
  emailVerified?: boolean;
  onCancel?: (orderId: string, reason: string) => Promise<void>;
  onNotify?: (message: string, type: 'success' | 'error') => void;
}> = ({ orders, emailVerified = true, onCancel, onNotify }) => {
    const { id } = useParams<{ id: string }>();
    const navigate = useNavigate();
    const [adminPhone, setAdminPhone] = useState(ADMIN_PHONE_NUMBER);
    const [showCancelModal, setShowCancelModal] = useState(false);
    const order = orders.find(o => o.id === id);

    useEffect(() => {
      let active = true;
      dataService
        .getSettings()
        .then((s) => {
          if (active && s.adminPhone) setAdminPhone(s.adminPhone);
        })
        .catch(() => {});
      return () => {
        active = false;
      };
    }, []);

    if (!order) return <div className="p-10 text-center">Order not found.</div>;

    const formatAddress = (addr: Address | string) => {
      if (typeof addr === 'string') return addr;
      if (!addr) return 'N/A';
      return `${addr.fullName}, ${addr.roomNumber}, ${addr.hostelBlock}\nPhone: ${addr.phone}`;
    };

    const trackMessage = encodeURIComponent(`Hi, I would like to track my order #${order.id}.`);
    const trackUrl = `https://wa.me/${adminPhone.replace(/\D/g, '')}?text=${trackMessage}`;

    return (
        <div className="max-w-4xl mx-auto px-4 py-8">
            <Link to="/orders" className="flex items-center gap-2 text-slate-500 hover:text-slate-900 mb-6 font-medium text-sm">
                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-4 h-4">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M10.5 19.5L3 12m0 0l7.5-7.5M3 12h18" />
                </svg>
                Back to Orders
            </Link>

            <div className="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden">
                <div className="p-6 md:p-8 border-b border-gray-100">
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
                        <div>
                            <h1 className="text-2xl font-bold text-gray-900">Order #{order.id.slice(-6)}</h1>
                            <p className="text-gray-500 text-sm mt-1">Placed on {new Date(order.date).toLocaleString()}</p>
                        </div>
                        <div className="flex flex-wrap gap-2.5 items-center">
                            {order.expectedDeliveryDate && order.status !== 'Cancelled' && order.status !== 'Delivered' && (
                                <div className="bg-blue-50 text-blue-700 px-4 py-2 rounded-lg text-sm font-bold border border-blue-100">
                                    Expected: {new Date(order.expectedDeliveryDate).toDateString()}
                                </div>
                            )}
                            {order.status === 'Pending' && onCancel && (
                                <button
                                    type="button"
                                    onClick={() => {
                                      if (!emailVerified) {
                                        onNotify?.('Please verify your email address before cancelling an order.', 'error');
                                        return;
                                      }
                                      setShowCancelModal(true);
                                    }}
                                    className="px-4 py-2 rounded-lg text-sm font-bold text-red-600 bg-red-50 hover:bg-red-100 border border-red-200 transition"
                                >
                                    Cancel Order
                                </button>
                            )}
                            <button 
                                onClick={() => window.open(trackUrl, '_blank')}
                                className="flex items-center gap-2 bg-green-500 hover:bg-green-600 text-white px-4 py-2 rounded-lg text-sm font-bold transition shadow-sm"
                            >
                                <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4" fill="currentColor" viewBox="0 0 24 24">
                                    <path d="M.057 24l1.687-6.163c-1.041-1.804-1.588-3.849-1.587-5.946.003-6.556 5.338-11.891 11.893-11.891 3.181.001 6.167 1.24 8.413 3.488 2.245 2.248 3.481 5.236 3.48 8.414-.003 6.557-5.338 11.892-11.893 11.892-1.99-.001-3.951-.5-5.688-1.448l-6.305 1.654zm6.597-3.807c1.676.995 3.276 1.591 5.392 1.592 5.448 0 9.886-4.434 9.889-9.885.002-5.462-4.415-9.89-9.881-9.892-5.452 0-9.887 4.434-9.889 9.884-.001 2.225.651 3.891 1.746 5.634l-.999 3.648 3.742-.981zm11.387-5.464c-.074-.124-.272-.198-.57-.347-.297-.149-1.758-.868-2.031-.967-.272-.099-.47-.149-.669.149-.198.297-.768.967-.941 1.165-.173.198-.347.223-.644.074-.297-.149-1.255-.462-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.297-.347.446-.521.151-.172.2-.296.3-.495.099-.198.05-.372-.025-.521-.075-.148-.669-1.611-.916-2.206-.242-.579-.487-.501-.669-.51l-.57-.01c-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.463 1.065 2.876 1.213 3.074.149.198 2.095 3.2 5.076 4.487.709.306 1.263.489 1.694.626.712.226 1.36.194 1.872.118.571-.085 1.758-.719 2.006-1.413.248-.695.248-1.29.173-1.414z"/>
                                </svg>
                                Track Order
                            </button>
                        </div>
                    </div>

                    <OrderTrackingStepper
                      status={order.status}
                      cancellationReason={order.cancellationReason}
                      cancelledBy={order.cancelledBy}
                      cancelledAt={order.cancelledAt}
                    />

                    {order.status === 'Delivered' && (
                      <div className="mt-8 bg-green-50 border border-green-200 rounded-xl p-6 text-center animate-fade-in">
                        <div className="w-16 h-16 bg-green-100 text-green-600 rounded-full flex items-center justify-center mx-auto mb-4">
                           <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-8 h-8">
                             <path fillRule="evenodd" d="M2.25 12c0-5.385 4.365-9.75 9.75-9.75s9.75 4.365 9.75 9.75-4.365 9.75-9.75 9.75S2.25 17.385 2.25 12zm13.36-1.814a.75.75 0 10-1.22-.872l-3.236 4.53L9.53 12.22a.75.75 0 00-1.06 1.06l2.25 2.25a.75.75 0 001.14-.094l3.75-5.25z" clipRule="evenodd" />
                           </svg>
                        </div>
                        <h3 className="text-xl font-bold text-green-800 mb-2">Order Delivered Successfully</h3>
                        <p className="text-green-700 mb-6">Share your experience and upload photos of your product for other students.</p>
                        {order.items.length > 0 && (
                          <button 
                              type="button"
                              onClick={() => navigate(`/product/${order.items[0].id}?review=1`)}
                              className="bg-amber-400 hover:bg-amber-500 text-slate-900 px-6 py-2.5 rounded-lg font-bold shadow-sm transition"
                          >
                            Write a Review
                          </button>
                        )}
                      </div>
                    )}
                </div>

                {onCancel && (
                  <CancelReasonModal
                    isOpen={showCancelModal}
                    title={`Cancel Order #${order.id.slice(-6)}`}
                    subtitle="Please let us know why you are cancelling. This will immediately update the order for our admin team."
                    reasons={USER_ORDER_CANCEL_REASONS}
                    keepLabel="Keep Order"
                    confirmLabel="Cancel Order"
                    onClose={() => setShowCancelModal(false)}
                    onConfirm={(reason) => onCancel(order.id, reason)}
                  />
                )}

                <div className="p-6 md:p-8 grid md:grid-cols-2 gap-8">
                    <div>
                        <h3 className="text-sm font-bold text-gray-500 uppercase mb-4">Items in Order</h3>
                        <div className="space-y-4">
                            {order.items.map(item => (
                                <div key={item.id} className="flex gap-4 items-start justify-between">
                                    <div className="flex gap-4 min-w-0">
                                        <Link to={`/product/${item.id}`} className="shrink-0">
                                            <img src={item.images[0]} alt={item.name} referrerPolicy="no-referrer" className="w-16 h-16 rounded-lg object-cover bg-gray-50 border border-gray-100" />
                                        </Link>
                                        <div className="min-w-0">
                                            <Link to={`/product/${item.id}`} className="font-bold text-gray-900 hover:text-blue-600 text-sm line-clamp-1">
                                                {item.name}
                                            </Link>
                                            <div className="text-xs text-gray-500 mt-1">Qty: {item.quantity} × ₹{item.price}</div>
                                            <div className="font-bold text-slate-900 text-sm mt-1">₹{item.price * item.quantity}</div>
                                            {order.status !== 'Cancelled' && (
                                              <button
                                                type="button"
                                                onClick={() => navigate(`/product/${item.id}?review=1`)}
                                                className="mt-2 inline-flex items-center gap-1 px-3 py-1 rounded-md bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-800 text-xs font-bold transition"
                                              >
                                                Write a Review
                                              </button>
                                            )}
                                        </div>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                    
                    <div className="space-y-6">
                        <div>
                            <h3 className="text-sm font-bold text-gray-500 uppercase mb-3">Delivery Address</h3>
                            <div className="text-sm text-gray-700 bg-gray-50 p-4 rounded-xl border border-gray-100 whitespace-pre-line leading-relaxed">
                                {formatAddress(order.deliveryAddress)}
                            </div>
                        </div>

                        <div>
                            <h3 className="text-sm font-bold text-gray-500 uppercase mb-3">Payment Summary</h3>
                            <div className="bg-gray-50 p-4 rounded-xl border border-gray-100">
                                <div className="flex justify-between text-sm text-gray-600 mb-2">
                                    <span>Payment Method</span>
                                    <span className="font-bold">{order.paymentMethod}</span>
                                </div>
                                <div className="flex justify-between text-base font-extrabold text-slate-900 pt-2 border-t border-gray-200">
                                    <span>Total Amount</span>
                                    <span>₹{order.totalAmount}</span>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

export const OrderHistoryPage: React.FC<{
  orders: Order[];
  customProjects?: CustomProjectRequest[];
  emailVerified?: boolean;
  onCancel: (id: string, reason: string) => Promise<void>;
  onCancelProject?: (id: string, reason: string) => Promise<void>;
  onOpenProjectInquiry?: () => void;
  onNotify?: (message: string, type: 'success' | 'error') => void;
}> = ({
  orders,
  customProjects = [],
  emailVerified = true,
  onCancel,
  onCancelProject,
  onOpenProjectInquiry,
  onNotify,
}) => {
    const [activeTab, setActiveTab] = useState<'orders' | 'projects'>('orders');
    const [cancelTarget, setCancelTarget] = useState<{
      type: 'order' | 'project';
      id: string;
      label: string;
    } | null>(null);

    const sortedOrders = [...orders].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
    const sortedProjects = [...customProjects].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
    const navigate = useNavigate();

    const openCancelOrder = (order: Order) => {
      if (!emailVerified) {
        onNotify?.('Please verify your email address before cancelling an order.', 'error');
        return;
      }
      setCancelTarget({
        type: 'order',
        id: order.id,
        label: `Order #${order.id.slice(-6)}`,
      });
    };

    const openCancelProject = (project: CustomProjectRequest) => {
      if (!emailVerified) {
        onNotify?.('Please verify your email address before cancelling a project request.', 'error');
        return;
      }
      setCancelTarget({
        type: 'project',
        id: project.id,
        label: project.title,
      });
    };

    const handleConfirmCancel = async (reason: string) => {
      if (!cancelTarget) return;
      if (cancelTarget.type === 'order') {
        await onCancel(cancelTarget.id, reason);
      } else if (onCancelProject) {
        await onCancelProject(cancelTarget.id, reason);
      }
    };

    const canCancelProject = (status: CustomProjectRequest['status']) =>
      status === 'New' || status === 'Reviewed' || status === 'Contacted';

    return (
        <div className="max-w-4xl mx-auto px-4 py-8">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6 md:mb-8">
                <h1 className="text-2xl md:text-3xl font-bold text-gray-900">Orders &amp; Projects</h1>
                <div className="inline-flex p-1 bg-slate-100 rounded-xl border border-slate-200/80 w-fit">
                    <button
                      type="button"
                      onClick={() => setActiveTab('orders')}
                      className={`px-4 py-2 rounded-lg text-xs sm:text-sm font-bold transition-colors ${
                        activeTab === 'orders'
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Product Orders ({sortedOrders.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab('projects')}
                      className={`px-4 py-2 rounded-lg text-xs sm:text-sm font-bold transition-colors ${
                        activeTab === 'projects'
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Custom Projects ({sortedProjects.length})
                    </button>
                </div>
            </div>

            {activeTab === 'orders' ? (
              <div className="space-y-6">
                  {sortedOrders.length === 0 ? (
                      <div className="text-center py-16 bg-white rounded-2xl border border-dashed border-gray-200">
                          <p className="text-gray-500 mb-4">You haven&apos;t placed any orders yet.</p>
                          <Link to="/" className="text-blue-600 font-bold hover:underline">Start Shopping</Link>
                      </div>
                  ) : (
                      sortedOrders.map(order => (
                          <div key={order.id} className="bg-white border border-gray-100 rounded-2xl p-5 sm:p-6 shadow-sm hover:shadow-md transition">
                              <div className="flex flex-col md:flex-row md:items-center justify-between mb-4 pb-4 border-b border-gray-50 gap-4">
                                  <div>
                                      <div className="flex flex-wrap items-center gap-2.5">
                                          <span className="font-bold text-lg text-gray-900">Order #{order.id.slice(-6)}</span>
                                          <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold uppercase tracking-wide ${
                                              order.status === 'Delivered' ? 'bg-green-100 text-green-700' :
                                              order.status === 'Cancelled' ? 'bg-red-100 text-red-700' :
                                              'bg-blue-50 text-blue-700'
                                          }`}>
                                              {order.status}
                                          </span>
                                      </div>
                                      <div className="text-xs text-gray-500 mt-1">{new Date(order.date).toLocaleString()}</div>
                                  </div>
                                  <div className="flex gap-2">
                                      {order.status === 'Pending' && (
                                          <button
                                            type="button"
                                            onClick={() => openCancelOrder(order)}
                                            className="text-red-600 text-sm font-bold hover:bg-red-50 border border-red-200 px-3.5 py-1.5 rounded-lg transition"
                                          >
                                              Cancel
                                          </button>
                                      )}
                                      <button
                                        type="button"
                                        onClick={() => navigate(`/order/${order.id}`)}
                                        className="text-blue-600 text-sm font-bold hover:bg-blue-50 px-3.5 py-1.5 rounded-lg transition border border-blue-100"
                                      >
                                          View Details
                                      </button>
                                  </div>
                              </div>

                              {order.status === 'Cancelled' && order.cancellationReason && (
                                <div className="mb-4 px-3.5 py-2.5 rounded-xl bg-red-50 border border-red-100 text-xs sm:text-sm text-red-800">
                                  <span className="font-bold">
                                    Cancelled{order.cancelledBy === 'admin' ? ' by store' : ''}:
                                  </span>{' '}
                                  {order.cancellationReason}
                                </div>
                              )}
                              
                              <div className="space-y-3 mb-4">
                                  {order.items.slice(0, 3).map(item => (
                                      <div key={item.id} className="flex items-center justify-between gap-3 text-sm">
                                          <div
                                            className="flex items-center gap-3 min-w-0 cursor-pointer"
                                            onClick={() => navigate(`/order/${order.id}`)}
                                          >
                                              <div className="w-8 h-8 rounded bg-gray-100 flex-shrink-0 overflow-hidden">
                                                  <img src={item.images[0]} alt="" referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                                              </div>
                                              <span className="text-gray-700 font-medium truncate">{item.name} <span className="text-gray-400 font-normal">x{item.quantity}</span></span>
                                          </div>
                                          <div className="flex items-center gap-2.5 shrink-0">
                                              {order.status !== 'Cancelled' && (
                                                <button
                                                  type="button"
                                                  onClick={() => navigate(`/product/${item.id}?review=1`)}
                                                  className="text-[11px] font-bold text-amber-800 bg-amber-50 hover:bg-amber-100 border border-amber-200 px-2.5 py-1 rounded-md transition"
                                                >
                                                  Review
                                                </button>
                                              )}
                                              <span className="font-bold text-gray-900">₹{item.price * item.quantity}</span>
                                          </div>
                                      </div>
                                  ))}
                                  {order.items.length > 3 && (
                                      <div className="text-xs text-gray-400 text-center pt-1">
                                          + {order.items.length - 3} more items
                                      </div>
                                  )}
                              </div>
                              
                              <div className="flex flex-col md:flex-row justify-between items-start md:items-center pt-2 border-t border-gray-50 gap-4">
                                  <div>
                                       {order.expectedDeliveryDate && order.status !== 'Delivered' && order.status !== 'Cancelled' && (
                                          <div className="flex items-center gap-2 text-sm text-blue-800 bg-blue-50 px-3 py-1.5 rounded-lg">
                                              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="w-4 h-4"><path d="M10.75 4.75a.75.75 0 00-1.5 0v4.5h-4.5a.75.75 0 000 1.5h5.25a.75.75 0 00.75-.75v-5.25z" /><path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM2.25 10A7.75 7.75 0 1110 2.25 7.75 7.75 0 012.25 10z" clipRule="evenodd" /></svg>
                                              <span className="font-semibold">Expected: {new Date(order.expectedDeliveryDate).toDateString()}</span>
                                          </div>
                                       )}
                                  </div>
                                  <div className="text-xl font-extrabold text-slate-900">Total: ₹{order.totalAmount}</div>
                              </div>
                          </div>
                      ))
                  )}
              </div>
            ) : (
              <div className="space-y-4">
                  {sortedProjects.length === 0 ? (
                      <div className="text-center py-16 bg-white rounded-2xl border border-dashed border-gray-200 px-4">
                          <p className="text-gray-500 mb-4">You haven&apos;t submitted any custom college project requests yet.</p>
                          {onOpenProjectInquiry ? (
                            <button
                              type="button"
                              onClick={onOpenProjectInquiry}
                              className="inline-flex items-center justify-center px-5 py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-sm font-bold transition"
                            >
                              Share a Project Idea
                            </button>
                          ) : (
                            <Link to="/" className="text-blue-600 font-bold hover:underline">Go to Store</Link>
                          )}
                      </div>
                  ) : (
                      sortedProjects.map((proj) => (
                          <div key={proj.id} className="bg-white border border-gray-100 rounded-2xl p-5 sm:p-6 shadow-sm space-y-3">
                              <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
                                  <div className="min-w-0">
                                      <div className="flex flex-wrap items-center gap-2 mb-1">
                                          <h3 className="text-lg font-bold text-slate-900">{proj.title}</h3>
                                          <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold uppercase tracking-wide ${
                                            proj.status === 'Completed' ? 'bg-green-100 text-green-700' :
                                            proj.status === 'Cancelled' ? 'bg-red-100 text-red-700' :
                                            proj.status === 'Archived' ? 'bg-slate-100 text-slate-600' :
                                            'bg-blue-50 text-blue-700'
                                          }`}>
                                            {proj.status}
                                          </span>
                                      </div>
                                      <div className="text-xs text-slate-500 flex flex-wrap gap-x-2 gap-y-1">
                                          <span className="font-mono">{proj.id}</span>
                                          <span>·</span>
                                          <span>{new Date(proj.date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</span>
                                          {proj.timeline && (
                                            <>
                                              <span>·</span>
                                              <span>{proj.timeline}</span>
                                            </>
                                          )}
                                      </div>
                                  </div>
                                  {canCancelProject(proj.status) && onCancelProject && (
                                    <button
                                      type="button"
                                      onClick={() => openCancelProject(proj)}
                                      className="text-red-600 text-sm font-bold hover:bg-red-50 border border-red-200 px-3.5 py-1.5 rounded-lg transition shrink-0 self-start"
                                    >
                                      Cancel Project
                                    </button>
                                  )}
                              </div>

                              <p className="text-sm text-slate-600 whitespace-pre-wrap leading-relaxed bg-slate-50 border border-slate-200/80 rounded-xl p-3.5">
                                {proj.description}
                              </p>

                              {proj.status === 'Cancelled' && proj.cancellationReason && (
                                <div className="px-3.5 py-2.5 rounded-xl bg-red-50 border border-red-100 text-xs sm:text-sm text-red-800">
                                  <span className="font-bold">
                                    Cancelled{proj.cancelledBy === 'admin' ? ' by store' : ''}:
                                  </span>{' '}
                                  {proj.cancellationReason}
                                  {proj.cancelledAt && !Number.isNaN(new Date(proj.cancelledAt).getTime()) && (
                                    <span className="block text-[11px] text-red-600/80 mt-0.5">
                                      {new Date(proj.cancelledAt).toLocaleString('en-IN')}
                                    </span>
                                  )}
                                </div>
                              )}
                          </div>
                      ))
                  )}
              </div>
            )}

            <CancelReasonModal
              isOpen={Boolean(cancelTarget)}
              title={`Cancel ${cancelTarget?.label || 'Item'}`}
              subtitle={
                cancelTarget?.type === 'project'
                  ? 'Tell us why you want to cancel this project request. It will immediately appear as cancelled on the admin page.'
                  : 'Tell us why you want to cancel this order. It will immediately appear as cancelled on the admin page.'
              }
              reasons={
                cancelTarget?.type === 'project'
                  ? USER_PROJECT_CANCEL_REASONS
                  : USER_ORDER_CANCEL_REASONS
              }
              keepLabel={cancelTarget?.type === 'project' ? 'Keep Project' : 'Keep Order'}
              confirmLabel="Confirm Cancellation"
              onClose={() => setCancelTarget(null)}
              onConfirm={handleConfirmCancel}
            />
        </div>
    );
};

export const ProfilePage: React.FC<{ user: User, onUpdate: (u: User) => void }> = ({ user, onUpdate }) => {
    const [isEditing, setIsEditing] = useState(false);
    const [formData, setFormData] = useState<Address>({
        fullName: user.address?.fullName || user.name,
        hostelBlock: user.address?.hostelBlock || user.hostelBlock || '',
        roomNumber: user.address?.roomNumber || '',
        phone: user.address?.phone || user.phone || ''
    });

    const [saving, setSaving] = useState(false);
    const [saveError, setSaveError] = useState<string | null>(null);

    useEffect(() => {
        setFormData({
            fullName: user.address?.fullName || user.name,
            hostelBlock: user.address?.hostelBlock || user.hostelBlock || '',
            roomNumber: user.address?.roomNumber || '',
            phone: user.address?.phone || user.phone || ''
        });
    }, [user]);

    const handleSave = async (e: React.FormEvent) => {
        e.preventDefault();
        setSaveError(null);
        const phoneCheck = validateIndianMobile(formData.phone);
        if (!phoneCheck.valid) {
            setSaveError(phoneCheck.error || 'Please enter a valid 10-digit Indian mobile number.');
            return;
        }
        setSaving(true);
        try {
            const normalizedForm: Address = {
                fullName: formData.fullName.trim(),
                hostelBlock: formData.hostelBlock.trim(),
                roomNumber: formData.roomNumber.trim(),
                phone: phoneCheck.normalized,
            };
            const updatedUser = await dataService.saveUserAddress(user, normalizedForm);
            onUpdate(updatedUser);
            setIsEditing(false);
        } catch (err) {
            console.error(err);
            setSaveError(
              err instanceof Error && err.message && !err.message.trim().startsWith('{')
                ? err.message
                : 'Failed to save delivery details. Please try again.'
            );
        } finally {
            setSaving(false);
        }
    };

    return (
        <div className="max-w-3xl mx-auto px-4 py-10">
            <h1 className="text-3xl font-bold text-gray-900 mb-8">My Profile</h1>
            
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <div className="col-span-1">
                    <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100 text-center">
                        <div className="w-24 h-24 bg-gradient-to-br from-blue-500 to-indigo-600 rounded-full flex items-center justify-center text-4xl font-bold text-white mx-auto mb-4 shadow-lg">
                            {user.name[0].toUpperCase()}
                        </div>
                        <h2 className="text-xl font-bold text-gray-900">{user.name}</h2>
                        <p className="text-gray-500 text-sm mb-4">{user.email}</p>
                        <div className="inline-block bg-gray-100 text-gray-600 px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wide">
                            {user.role}
                        </div>
                    </div>
                </div>

                <div className="col-span-1 md:col-span-2">
                    <div className="bg-white p-6 md:p-8 rounded-2xl shadow-sm border border-gray-100">
                        <div className="flex justify-between items-center mb-6">
                            <h3 className="font-bold text-lg text-gray-800">Delivery Information</h3>
                            <button 
                                onClick={() => setIsEditing(!isEditing)} 
                                className="text-blue-600 hover:text-blue-700 text-sm font-bold bg-blue-50 hover:bg-blue-100 px-4 py-2 rounded-lg transition"
                            >
                                {isEditing ? 'Cancel Edit' : 'Edit Details'}
                            </button>
                        </div>

                        {isEditing ? (
                            <form onSubmit={handleSave} className="space-y-5 animate-fade-in">
                                <div>
                                    <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Full Name</label>
                                    <input required className="input-primary w-full" value={formData.fullName} onChange={e => setFormData({...formData, fullName: e.target.value})} />
                                </div>
                                <div className="grid grid-cols-2 gap-4">
                                    <div>
                                        <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Hostel Block</label>
                                        <input required className="input-primary w-full" value={formData.hostelBlock} onChange={e => setFormData({...formData, hostelBlock: e.target.value})} placeholder="e.g. Block A" />
                                    </div>
                                    <div>
                                        <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Room No.</label>
                                        <input required className="input-primary w-full" value={formData.roomNumber} onChange={e => setFormData({...formData, roomNumber: e.target.value})} placeholder="e.g. 101" />
                                    </div>
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Indian Mobile Number</label>
                                    <input required type="tel" inputMode="tel" maxLength={18} placeholder="+91 98765 43210" className="input-primary w-full" value={formData.phone} onChange={e => setFormData({...formData, phone: e.target.value})} />
                                </div>
                                {saveError && (
                                  <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs font-semibold text-red-700">
                                    {saveError}
                                  </div>
                                )}
                                <button type="submit" disabled={saving} className="w-full bg-slate-900 text-white font-bold py-3 rounded-xl hover:bg-slate-800 transition shadow-lg mt-2 disabled:opacity-50">
                                    {saving ? 'Saving...' : 'Save Changes'}
                                </button>
                            </form>
                        ) : (
                            <div className="space-y-4">
                                {user.address ? (
                                    <>
                                        <div className="flex items-start gap-3">
                                            <div className="mt-1 text-gray-400">
                                                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="w-5 h-5"><path fillRule="evenodd" d="M10 2c-1.716 0-3.408.106-5.07.31C3.806 2.45 3 3.414 3 4.517V17.25a3 3 0 003 3h8a3 3 0 003-3V4.517c0-1.103-.806-2.068-1.93-2.207A41.403 41.403 0 0010 2z" clipRule="evenodd" /></svg>
                                            </div>
                                            <div>
                                                <div className="text-xs font-bold text-gray-500 uppercase mb-0.5">Address</div>
                                                <div className="text-gray-900 font-medium">{user.address.roomNumber}, {user.address.hostelBlock}</div>
                                                <div className="text-gray-600 text-sm">{user.address.fullName}</div>
                                            </div>
                                        </div>
                                        <div className="flex items-start gap-3">
                                             <div className="mt-1 text-gray-400">
                                                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="w-5 h-5"><path fillRule="evenodd" d="M2 3.5A1.5 1.5 0 013.5 2h1.148a1.5 1.5 0 011.465 1.175l.716 3.223a1.5 1.5 0 01-1.052 1.767l-.933.267c-.41.117-.643.555-.48.95a11.542 11.542 0 006.254 6.254c.395.163.833-.07.95-.48l.267-.933a1.5 1.5 0 011.767-1.052l3.223.716A1.5 1.5 0 0118 15.352V16.5a1.5 1.5 0 01-1.5 1.5H15c-1.149 0-2.263-.15-3.326-.43A13.022 13.022 0 012.43 8.326 13.019 13.019 0 012 5V3.5z" clipRule="evenodd" /></svg>
                                             </div>
                                             <div>
                                                <div className="text-xs font-bold text-gray-500 uppercase mb-0.5">Phone</div>
                                                <div className="text-gray-900 font-medium">{user.address.phone}</div>
                                             </div>
                                        </div>
                                    </>
                                ) : (
                                    <div className="bg-yellow-50 text-yellow-800 p-4 rounded-xl border border-yellow-200 text-sm text-center">
                                        <p className="font-bold mb-1">Incomplete Profile</p>
                                        <p>Please add your address and contact details.</p>
                                    </div>
                                )}
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
};
