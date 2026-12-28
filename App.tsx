
import React, { useState, useEffect, useCallback } from 'react';
import { HashRouter as Router, Routes, Route, Link, Navigate, useNavigate, useLocation } from 'react-router-dom';
import { onAuthStateChanged } from 'firebase/auth';
import { HomePage, ProductDetailPage, IdeasPage, CheckoutPage, OrderPaymentPage, LoginPage, RegisterPage, OrderHistoryPage, ProfilePage, OrderSuccessPage, OrderDetailPage, WishlistPage } from './components/StorePages';
import { AdminDashboard } from './components/AdminPages';
import { ErrorBoundary } from './components/ErrorBoundary';
import { BrandWordmark } from './components/BrandWordmark';
import { ProjectInquiryWidget } from './components/ProjectInquiryWidget';
import { ButtonThemesProvider } from './components/ButtonThemesContext';
import { SiteIntroTour, INTRO_TOUR_STORAGE_KEY } from './components/SiteIntroTour';
import { RouteSeoManager } from './components/SeoHead';
import { dataService } from './services/dataService';
import { auth } from './firebase';
import { Product, CartItem, User, Order, PaymentStatus, CustomProjectRequest, Address, ProductRatingSummary, OWNER_CONTACT_EMAIL } from './types';

// --- Notification Toast Component ---

const NotificationToast: React.FC<{ message: string; type: 'success' | 'error'; onClose: () => void }> = ({ message, type, onClose }) => {
  useEffect(() => {
    const timer = setTimeout(onClose, 3000); // Auto close after 3 seconds
    return () => clearTimeout(timer);
  }, [onClose]);

  return (
    <div className={`fixed top-24 right-4 z-[100] bg-white border-l-4 ${type === 'success' ? 'border-green-500' : 'border-red-500'} shadow-2xl rounded-r-lg p-4 flex items-start gap-3 animate-slide-up min-w-[300px]`}>
       <div className={`${type === 'success' ? 'text-green-500' : 'text-red-500'}`}>
          {type === 'success' ? (
             <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-6 h-6">
                <path fillRule="evenodd" d="M2.25 12c0-5.385 4.365-9.75 9.75-9.75s9.75 4.365 9.75 9.75-4.365 9.75-9.75 9.75S2.25 17.385 2.25 12zm13.36-1.814a.75.75 0 10-1.22-.872l-3.236 4.53L9.53 12.22a.75.75 0 00-1.06 1.06l2.25 2.25a.75.75 0 001.14-.094l3.75-5.25z" clipRule="evenodd" />
             </svg>
          ) : (
             <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-6 h-6">
                <path fillRule="evenodd" d="M12 2.25c-5.385 0-9.75 4.365-9.75 9.75s4.365 9.75 9.75 9.75 9.75-4.365 9.75-9.75S17.385 2.25 12 2.25zm-1.72 6.97a.75.75 0 10-1.06 1.06L10.94 12l-1.72 1.72a.75.75 0 101.06 1.06L12 13.06l1.72 1.72a.75.75 0 101.06-1.06L13.06 12l1.72-1.72a.75.75 0 10-1.06-1.06L12 10.94l-1.72-1.72z" clipRule="evenodd" />
             </svg>
          )}
       </div>
       <div className="flex-1">
          <h3 className="font-bold text-gray-900">{type === 'success' ? 'Success' : 'Error'}</h3>
          <p className="text-sm text-gray-600 mt-1">{message}</p>
       </div>
       <button onClick={onClose} className="text-gray-400 hover:text-gray-600">
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5">
             <path fillRule="evenodd" d="M5.47 5.47a.75.75 0 011.06 0L12 10.94l5.47-5.47a.75.75 0 111.06 1.06L13.06 12l5.47 5.47a.75.75 0 11-1.06 1.06L12 13.06l-5.47 5.47a.75.75 0 01-1.06-1.06L10.94 12 5.47 6.53a.75.75 0 010-1.06z" clipRule="evenodd" />
          </svg>
       </button>
    </div>
  );
};

// --- Shared Layout Components ---

const Navbar: React.FC<{
  cartCount: number;
  wishlistCount: number;
  user: User | null;
  onLogout: () => void;
  isVisible: boolean;
}> = ({ cartCount, wishlistCount, user, onLogout, isVisible }) => {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    setIsMenuOpen(false);
  }, [location]);

  // Keep bar visible while the mobile drawer is open
  const shown = isVisible || isMenuOpen;

  const isHomePage = location.pathname === '/';
  const showBackButton = !isHomePage;

  return (
    <nav
      className={`fixed top-0 left-0 right-0 z-50 h-14 md:h-16 bg-white/75 backdrop-blur-xl backdrop-saturate-150 text-slate-900 border-b border-slate-200/70 shadow-sm transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] will-change-transform ${
        shown ? 'translate-y-0' : '-translate-y-full'
      }`}
    >
      <div className="max-w-[1600px] mx-auto px-4 h-full">
        <div className="flex justify-between items-center h-full">
          
          {/* Left Side: Back Button & Logo */}
          <div className="flex items-center gap-2.5 sm:gap-4 min-w-0">
            {showBackButton && (
              <button 
                type="button"
                onClick={() => navigate(-1)} 
                aria-label="Go back"
                className="group/back flex items-center gap-1.5 text-slate-700 hover:text-blue-600 font-semibold text-sm transition-all duration-150 min-h-[40px] px-2.5 rounded-lg hover:bg-slate-900/5 active:scale-95 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
              >
                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-5 h-5 transition-transform duration-150 group-hover/back:-translate-x-0.5">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M10.5 19.5L3 12m0 0l7.5-7.5M3 12h18" />
                </svg>
                <span className="hidden md:inline">Back</span>
              </button>
            )}

            <Link to="/" className="group z-50 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 rounded-sm transition-opacity duration-150 hover:opacity-85">
              <BrandWordmark variant="light" size="md" />
            </Link>
          </div>

          {/* Right Side: Desktop Menu */}
          <div className="hidden md:flex items-center gap-1.5">
            <Link to="/" className={`px-3.5 py-2 rounded-lg text-sm font-bold whitespace-nowrap transition-all duration-150 active:scale-[0.97] ${isHomePage ? 'bg-blue-600/10 text-blue-700' : 'text-slate-600 hover:bg-slate-900/5 hover:text-slate-900'}`}>
              Store
            </Link>

            <Link to="/ideas" data-tour="ideas" className={`px-3.5 py-2 rounded-lg text-sm font-bold whitespace-nowrap transition-all duration-150 active:scale-[0.97] ${location.pathname === '/ideas' ? 'bg-blue-600/10 text-blue-700' : 'text-slate-600 hover:bg-slate-900/5 hover:text-slate-900'}`}>
              Project Ideas
            </Link>

            {user && user.role === 'user' && (
              <Link to="/orders" className={`px-3.5 py-2 rounded-lg text-sm font-bold whitespace-nowrap transition-all duration-150 active:scale-[0.97] ${location.pathname === '/orders' ? 'bg-blue-600/10 text-blue-700' : 'text-slate-600 hover:bg-slate-900/5 hover:text-slate-900'}`}>
                My Orders
              </Link>
            )}

            <Link to="/wishlist" className="group relative px-4 py-2 flex items-center">
              <div className="relative">
                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className={`w-6 h-6 transition-colors ${location.pathname === '/wishlist' ? 'text-red-500' : 'text-slate-600 group-hover:text-red-500'}`}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M21 8.25c0-2.485-2.099-4.5-4.688-4.5-1.935 0-3.597 1.126-4.312 2.733-.715-1.607-2.377-2.733-4.313-2.733C5.1 3.75 3 5.765 3 8.25c0 7.22 9 12 9 12s9-4.78 9-12Z" />
                </svg>
                {wishlistCount > 0 && (
                    <span className="absolute -top-2 -right-2 bg-red-500 text-white text-[10px] font-bold px-1.5 py-0.5 rounded-full min-w-[18px] text-center shadow-sm border-2 border-white">
                    {wishlistCount}
                    </span>
                )}
              </div>
            </Link>
            
            <Link to="/cart" data-tour="cart" className="group relative px-4 py-2 flex items-center">
              <div className="relative">
                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className={`w-6 h-6 transition-colors ${location.pathname === '/cart' ? 'text-blue-600' : 'text-slate-600 group-hover:text-blue-600'}`}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 10.5V6a3.75 3.75 0 10-7.5 0v4.5m11.356-1.993l1.263 12c.07.665-.45 1.243-1.119 1.243H4.25a1.125 1.125 0 01-1.12-1.243l1.264-12A1.125 1.125 0 015.513 7.5h12.974c.576 0 1.059.435 1.119 1.007zM8.625 10.5a.375.375 0 11-.75 0 .375.375 0 01.75 0zm7.5 0a.375.375 0 11-.75 0 .375.375 0 01.75 0z" />
                </svg>
                {cartCount > 0 && (
                    <span className="absolute -top-2 -right-2 bg-red-500 text-white text-[10px] font-bold px-1.5 py-0.5 rounded-full min-w-[18px] text-center shadow-sm border-2 border-white">
                    {cartCount}
                    </span>
                )}
              </div>
            </Link>

            {user?.role === 'admin' && (
               <Link to="/admin" className="ml-2 bg-slate-900 hover:bg-slate-800 text-white px-4 py-2 rounded-lg font-bold text-sm shadow-md transition">
                  Admin
               </Link>
            )}

            <div className="w-px h-6 bg-gray-200 mx-2"></div>

            {user ? (
              <div data-tour="account" className="flex items-center gap-3">
                <Link to="/profile" className="w-9 h-9 rounded-full bg-gradient-to-br from-blue-500 to-indigo-600 text-white flex items-center justify-center font-bold text-sm shadow-md hover:shadow-lg transition">
                  {user.name[0].toUpperCase()}
                </Link>
                <button onClick={onLogout} className="text-sm font-semibold text-gray-500 hover:text-red-500 transition">Logout</button>
              </div>
            ) : (
              <Link to="/login" data-tour="account" className="bg-blue-600 hover:bg-blue-700 text-white px-5 py-2 rounded-lg text-sm font-bold transition-all shadow hover:shadow-md active:scale-95">
                Login
              </Link>
            )}
          </div>

          {/* Mobile Menu Button */}
          <div className="flex items-center gap-4 md:hidden">
             <Link to="/cart" data-tour="cart" className="relative p-1">
              <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-6 h-6 text-slate-800">
                <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 10.5V6a3.75 3.75 0 10-7.5 0v4.5m11.356-1.993l1.263 12c.07.665-.45 1.243-1.119 1.243H4.25a1.125 1.125 0 01-1.12-1.243l1.264-12A1.125 1.125 0 015.513 7.5h12.974c.576 0 1.059.435 1.119 1.007zM8.625 10.5a.375.375 0 11-.75 0 .375.375 0 01.75 0zm7.5 0a.375.375 0 11-.75 0 .375.375 0 01.75 0z" />
              </svg>
              {cartCount > 0 && (
                <span className="absolute -top-1 -right-1 bg-red-500 text-white text-[10px] font-bold px-1.5 py-0.5 rounded-full min-w-[18px] text-center shadow-sm border border-white">
                  {cartCount}
                </span>
              )}
            </Link>
            <button 
              type="button"
              aria-label={isMenuOpen ? 'Close menu' : 'Open menu'}
              onClick={() => setIsMenuOpen(!isMenuOpen)}
              className="w-10 h-10 flex items-center justify-center rounded-lg text-slate-800 hover:bg-slate-900/5 active:scale-95 transition-all duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              {isMenuOpen ? (
                <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              ) : (
                <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
                </svg>
              )}
            </button>
          </div>
        </div>

        {/* Mobile Dropdown */}
        {isMenuOpen && (
          <div className="md:hidden pt-3 pb-3 mt-1 animate-menu-drop bg-white/90 backdrop-blur-xl backdrop-saturate-150 rounded-xl shadow-2xl border border-slate-200/80 absolute left-3 right-3 top-[60px] px-4 z-50">
            <div className="flex flex-col space-y-1">
              <Link to="/" className="text-slate-700 hover:text-blue-600 hover:bg-slate-900/5 font-bold py-2.5 px-2 rounded-lg transition-colors flex items-center gap-3">
                 Home
              </Link>
              <Link to="/ideas" className="text-slate-700 hover:text-blue-600 hover:bg-slate-900/5 font-bold py-2.5 px-2 rounded-lg transition-colors flex items-center gap-3">
                 Project Ideas
              </Link>
              <Link to="/wishlist" className="text-slate-700 hover:text-blue-600 hover:bg-slate-900/5 font-bold py-2.5 px-2 rounded-lg transition-colors flex items-center gap-3">
                 My Wishlist ({wishlistCount})
              </Link>
              {user && user.role === 'user' && (
                <Link to="/orders" className="text-slate-700 hover:text-blue-600 hover:bg-slate-900/5 font-bold py-2.5 px-2 rounded-lg transition-colors flex items-center gap-3">
                   My Orders
                </Link>
              )}
              {user?.role === 'admin' && (
                <Link to="/admin" className="text-slate-700 hover:text-blue-600 hover:bg-slate-900/5 font-bold py-2.5 px-2 rounded-lg transition-colors flex items-center gap-3">
                   Admin Panel
                </Link>
              )}
              
              <div className="pt-3 mt-2 border-t border-slate-200/70 flex items-center justify-between pb-1">
                 {user ? (
                   <div className="flex items-center justify-between w-full">
                     <div className="flex items-center gap-3">
                       <Link to="/profile" className="w-9 h-9 rounded-full bg-blue-100 text-blue-600 flex items-center justify-center font-bold text-sm">
                          {user.name[0].toUpperCase()}
                       </Link>
                       <span className="text-sm font-bold text-slate-900">{user.name}</span>
                     </div>
                     <button onClick={onLogout} className="text-xs text-red-600 font-bold border border-red-200 px-3 py-1.5 rounded-lg hover:bg-red-50 transition-colors">Logout</button>
                   </div>
                 ) : (
                   <Link to="/login" className="w-full text-center bg-slate-900 hover:bg-slate-800 text-white py-2.5 rounded-lg font-bold shadow-sm transition-colors">
                     Login / Register
                   </Link>
                 )}
              </div>
            </div>
          </div>
        )}
      </div>
    </nav>
  );
};

const Footer: React.FC<{ onOpenProjectInquiry: () => void; onStartTour: () => void }> = ({ onOpenProjectInquiry, onStartTour }) => (
  <footer className="bg-white border-t border-gray-200 text-slate-600 py-10 mt-auto">
    <div className="max-w-[1600px] mx-auto px-4">
      <div className="grid grid-cols-1 md:grid-cols-4 gap-8 mb-8 text-center md:text-left">
        <div className="col-span-1 md:col-span-2">
           <div className="flex items-center justify-center md:justify-start mb-4">
             <BrandWordmark variant="light" size="sm" />
           </div>
           <p className="text-sm text-gray-500 max-w-sm mx-auto md:mx-0">
             Empowering innovators with high-quality components, tools, and ready-made projects. Delivered right to your doorstep.
           </p>
        </div>
        <div>
          <h3 className="text-slate-900 font-bold mb-4">Quick Links</h3>
          <ul className="space-y-2 text-sm">
            <li><Link to="/" className="hover:text-blue-600 transition">Store</Link></li>
            <li><Link to="/ideas" className="hover:text-blue-600 transition">Project Ideas</Link></li>
            <li><Link to="/cart" className="hover:text-blue-600 transition">My Cart</Link></li>
          </ul>
        </div>
        <div>
          <h3 className="text-slate-900 font-bold mb-4">Support</h3>
          <ul className="space-y-2 text-sm">
             <li>
               <button
                 type="button"
                 onClick={onOpenProjectInquiry}
                 className="hover:text-blue-600 transition"
               >
                 Custom Project Request
               </button>
             </li>
             <li><Link to="/ideas" className="hover:text-blue-600 transition">Project Guidance</Link></li>
             <li><Link to="/orders" className="hover:text-blue-600 transition">Track Orders</Link></li>
             <li>
               <button
                 type="button"
                 onClick={onStartTour}
                 className="hover:text-blue-600 transition"
               >
                 Site Guide
               </button>
             </li>
          </ul>
        </div>
      </div>
      <div className="pt-8 border-t border-gray-100 text-center text-sm text-gray-400">
        <p>&copy; {new Date().getFullYear()} Still Searching (stillsearching.in). All rights reserved.</p>
      </div>
    </div>
  </footer>
);

const CartPage: React.FC<{ cart: CartItem[], updateQty: (id: string, d: number) => void }> = ({ cart, updateQty }) => {
  const navigate = useNavigate();
  const subtotal = cart.reduce((acc, item) => acc + (item.price * item.quantity), 0);

  if (cart.length === 0) {
    return (
      <div className="max-w-2xl mx-auto py-24 text-center px-4">
        <div className="inline-flex items-center justify-center w-24 h-24 bg-gray-100 rounded-full mb-6 text-gray-400">
           <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-12 h-12">
             <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 3h1.386c.51 0 .955.343 1.087.835l.383 1.437M7.5 14.25a3 3 0 00-3 3h15.75m-12.75-3h11.218c1.121-2.3 2.1-4.684 2.924-7.138a60.114 60.114 0 00-16.536-1.84M7.5 14.25L5.106 5.272M6 20.25a.75.75 0 11-1.5 0 .75.75 0 011.5 0zm12.75 0a.75.75 0 11-1.5 0 .75.75 0 011.5 0z" />
           </svg>
        </div>
        <h2 className="text-3xl font-bold mb-4 text-gray-800">Your cart is empty</h2>
        <p className="text-gray-500 mb-8 text-lg">Looks like you haven't added any components yet.</p>
        <Link to="/" className="text-white bg-blue-600 px-8 py-3 rounded-xl font-semibold hover:bg-blue-700 transition shadow-lg inline-block hover:-translate-y-1">Start Shopping</Link>
      </div>
    );
  }

  return (
    <div className="max-w-[1600px] mx-auto px-4 py-8">
      <h1 className="text-2xl md:text-3xl font-bold mb-8 text-gray-900">Shopping Cart</h1>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
        <div className="md:col-span-2 space-y-4">
          {cart.map(item => (
            <div key={item.id} className="flex gap-4 bg-white p-4 rounded-xl shadow-sm border border-gray-100 hover:shadow-md transition">
              <img src={item.images[0]} alt={item.name} referrerPolicy="no-referrer" className="w-20 h-20 md:w-24 md:h-24 object-cover rounded-lg bg-gray-50 border" />
              <div className="flex-1 flex flex-col justify-between">
                <div>
                    <h3 className="font-bold text-base md:text-lg text-gray-800 line-clamp-1">{item.name}</h3>
                    <p className="text-gray-500 text-xs md:text-sm">₹{item.price} per unit</p>
                </div>
                <div className="flex items-center gap-3 bg-gray-50 w-fit rounded-full px-2 py-1 border border-gray-200 mt-2">
                    <button onClick={() => updateQty(item.id, -1)} className="w-6 h-6 md:w-8 md:h-8 flex items-center justify-center rounded-full bg-white hover:bg-gray-200 font-bold shadow-sm transition">-</button>
                    <span className="font-semibold text-gray-700 w-4 text-center text-sm">{item.quantity}</span>
                    <button onClick={() => updateQty(item.id, 1)} className="w-6 h-6 md:w-8 md:h-8 flex items-center justify-center rounded-full bg-white hover:bg-gray-200 font-bold shadow-sm transition">+</button>
                </div>
              </div>
              <div className="text-right font-bold text-base md:text-lg text-slate-900">
                ₹{item.price * item.quantity}
              </div>
            </div>
          ))}
        </div>
        <div className="bg-white p-6 rounded-xl shadow-lg border border-gray-100 h-fit">
          <h3 className="text-xl font-bold mb-6">Order Summary</h3>
          <div className="flex justify-between mb-4 text-gray-600">
            <span>Subtotal</span>
            <span>₹{subtotal}</span>
          </div>
          <div className="text-xs text-gray-400 mb-6 pb-6 border-b border-gray-100">
            * Delivery & Payment fees calculated at checkout.
          </div>
          <div className="flex justify-between mb-6 font-bold text-2xl text-slate-900">
            <span>Total</span>
            <span>₹{subtotal}</span>
          </div>
          <button
            onClick={() => navigate('/checkout')}
            className="w-full bg-slate-900 text-white py-4 rounded-xl font-bold hover:bg-slate-800 transition shadow-lg active:scale-95"
          >
            Proceed to Checkout
          </button>
        </div>
      </div>
    </div>
  );
};

// --- Minimal Admin Header (no storefront navigation) ---

const AdminTopBar: React.FC<{
  user: User | null;
  onLogout: () => void;
}> = ({ user, onLogout }) => {
  const initial = (user?.name || user?.email || 'A').trim().charAt(0).toUpperCase();

  return (
    <header className="bg-slate-900 text-white border-b border-slate-800 sticky top-0 z-50">
      <div className="max-w-7xl mx-auto px-4 h-16 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <BrandWordmark variant="dark" size="sm" />
          <span className="text-[11px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-md bg-blue-500/20 text-blue-300 border border-blue-400/30">
            Admin
          </span>
        </div>

        <div className="flex items-center gap-3">
          {user && (
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-full bg-slate-700 text-slate-100 text-xs font-bold flex items-center justify-center border border-slate-600">
                {initial}
              </div>
              <div className="hidden sm:flex flex-col leading-tight">
                <span className="text-sm font-semibold text-white truncate max-w-[160px]">
                  {user.name || 'Administrator'}
                </span>
                <span className="text-[11px] text-slate-400 truncate max-w-[180px]">
                  {user.email}
                </span>
              </div>
            </div>
          )}

          {user && (
            <button
              type="button"
              onClick={onLogout}
              className="px-3.5 py-1.5 rounded-lg text-xs font-bold text-slate-200 bg-slate-800 hover:bg-red-600 hover:text-white border border-slate-700 hover:border-red-500 transition-colors"
            >
              Logout
            </button>
          )}
        </div>
      </div>
    </header>
  );
};

// --- App Wrapper to Provide Navigation Context ---

const AppContent: React.FC = () => {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [products, setProducts] = useState<Product[]>([]);
  const [reviewRatings, setReviewRatings] = useState<Record<string, ProductRatingSummary>>({});
  const [loadingProducts, setLoadingProducts] = useState(true);
  const [productsError, setProductsError] = useState<string | null>(null);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [customProjects, setCustomProjects] = useState<CustomProjectRequest[]>([]);
  const [wishlist, setWishlist] = useState<string[]>([]);
  const [verifyingEmail, setVerifyingEmail] = useState(false);
  const [notification, setNotification] = useState<{ message: string; type: 'success' | 'error' } | null>(null);
  const [isInquiryOpen, setIsInquiryOpen] = useState(false);
  const [contactEmail, setContactEmail] = useState(OWNER_CONTACT_EMAIL);
  const [isNavbarVisible, setIsNavbarVisible] = useState(true);
  const [introTourOpen, setIntroTourOpen] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const isAdminView = location.pathname.startsWith('/admin');

  // Auto-open the spotlight intro tour once on the user's first visit to the storefront
  useEffect(() => {
    if (!authReady || loadingProducts || isAdminView || location.pathname !== '/') return;
    let seen = false;
    try {
      seen = Boolean(window.localStorage.getItem(INTRO_TOUR_STORAGE_KEY));
    } catch {
      seen = true;
    }
    if (seen) return;
    const timer = window.setTimeout(() => {
      setIntroTourOpen(true);
    }, 650);
    return () => window.clearTimeout(timer);
  }, [authReady, loadingProducts, isAdminView, location.pathname]);

  // Always reveal navbar when changing routes
  useEffect(() => {
    setIsNavbarVisible(true);
  }, [location.pathname]);

  // Hide title bar when scrolling downward through the page; show when scrolling/dragging back up
  useEffect(() => {
    if (isAdminView) {
      setIsNavbarVisible(true);
      return;
    }

    let lastScrollY = window.scrollY;
    let ticking = false;

    const updateNavbar = () => {
      const currentY = Math.max(0, window.scrollY);
      const delta = currentY - lastScrollY;

      if (currentY <= 48) {
        setIsNavbarVisible(true);
        lastScrollY = currentY;
      } else if (delta > 8) {
        // Scrolling down (content moves up) -> hide title bar to maximize space
        setIsNavbarVisible(false);
        lastScrollY = currentY;
      } else if (delta < -6) {
        // Scrolling back up / dragging downward -> reveal title bar
        setIsNavbarVisible(true);
        lastScrollY = currentY;
      }
      ticking = false;
    };

    const handleScroll = () => {
      if (!ticking) {
        ticking = true;
        window.requestAnimationFrame(updateNavbar);
      }
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, [isAdminView]);

  const notify = useCallback((message: string, type: 'success' | 'error') => {
    setNotification({ message, type });
  }, []);

  const loadProducts = useCallback(async () => {
    setProductsError(null);
    setLoadingProducts(true);
    try {
      const list = await dataService.getProducts();
      setProducts(list);
    } catch (err) {
      console.error('Failed to load products:', err);
      setProductsError('Could not connect to the store database. Please check your internet connection and tap Retry.');
      notify('Failed to load products from database', 'error');
    } finally {
      setLoadingProducts(false);
    }
  }, [notify]);

  const loadOrders = useCallback(
    async (activeUser: User | null) => {
      if (!activeUser) {
        setOrders([]);
        return;
      }
      try {
        const list = await dataService.getOrders(activeUser.role === 'admin', activeUser.id);
        setOrders(list);
      } catch (err) {
        console.error('Failed to load orders:', err);
        notify('Failed to load orders', 'error');
      }
    },
    [notify]
  );

  const loadCustomProjects = useCallback(
    async (activeUser: User | null) => {
      if (!activeUser || activeUser.emailVerified === false) {
        setCustomProjects([]);
        return;
      }
      try {
        const list = await dataService.getCustomProjects(activeUser.role === 'admin', activeUser.id);
        setCustomProjects(list);
      } catch (err) {
        console.warn('Could not load custom projects (updated Firestore rules may need deployment):', err);
      }
    },
    []
  );

  // Public storefront catalog & real review rating summaries load
  useEffect(() => {
    void loadProducts();
    dataService
      .getAllReviewRatings()
      .then((stats) => setReviewRatings(stats))
      .catch(() => {});
  }, [loadProducts]);

  const handleReviewStatsChange = useCallback((productId: string, summary: ProductRatingSummary) => {
    setReviewRatings((prev) => ({
      ...prev,
      [productId]: summary,
    }));
  }, []);

  // Real-time sync for Orders & Custom Projects so cancellations appear instantly on Admin & User views
  useEffect(() => {
    const uid = user?.id;
    const isAdminUser = user?.role === 'admin';
    const isVerified = user?.emailVerified !== false;

    if (!uid || !isVerified) {
      setOrders([]);
      setCustomProjects([]);
      return;
    }

    const unsubscribeOrders = dataService.subscribeOrders(
      Boolean(isAdminUser),
      uid,
      (list) => setOrders(list),
      (err) => {
        console.error('Live orders sync error:', err);
      }
    );

    const unsubscribeProjects = dataService.subscribeCustomProjects(
      Boolean(isAdminUser),
      uid,
      (list) => setCustomProjects(list),
      (err) => {
        console.warn('Live custom projects sync unavailable (deploy updated firestore.rules):', err);
      }
    );

    return () => {
      unsubscribeOrders();
      unsubscribeProjects();
    };
  }, [user?.id, user?.role, user?.emailVerified]);

  // Load owner contact email from store settings when signed in
  useEffect(() => {
    if (!user) {
      setContactEmail(OWNER_CONTACT_EMAIL);
      return;
    }
    let active = true;
    dataService
      .getSettings()
      .then((s) => {
        if (active && s.contactEmail) setContactEmail(s.contactEmail);
      })
      .catch(() => {
        // Fallback silently to default owner email
      });
    return () => {
      active = false;
    };
  }, [user]);

  // Firebase Auth readiness gate (with redirect completion and safety timeout)
  useEffect(() => {
    let active = true;
    const safetyTimer = window.setTimeout(() => {
      if (active) setAuthReady(true);
    }, 5000);

    dataService
      .consumeRedirectResult()
      .then((redirectUser) => {
        if (!active || !redirectUser) return;
        setUser(redirectUser);
        setWishlist(redirectUser.wishlist || []);
        notify(`Signed in as ${redirectUser.name}`, 'success');
      })
      .catch((err) => {
        console.error('Redirect sign-in failed:', err);
      });

    const unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
      window.clearTimeout(safetyTimer);
      if (!active) return;
      if (!fbUser) {
        setUser(null);
        setWishlist([]);
        setOrders([]);
        setCustomProjects([]);
        setAuthReady(true);
        return;
      }
      try {
        const profile = await dataService.syncAuthUser(fbUser);
        if (!active) return;
        setUser(profile);
        setWishlist(profile.wishlist || []);
      } catch (err) {
        console.error('Failed to sync user profile:', err);
        if (!active) return;
        setUser(null);
        setWishlist([]);
        notify('Failed to load account profile', 'error');
      } finally {
        if (active) setAuthReady(true);
      }
    });
    return () => {
      active = false;
      window.clearTimeout(safetyTimer);
      unsubscribe();
    };
  }, [notify]);

  const handleGoogleSignIn = async () => {
    const signedInUser = await dataService.signInWithGoogle();
    setUser(signedInUser);
    setWishlist(signedInUser.wishlist || []);
    await loadOrders(signedInUser);
    notify(`Signed in as ${signedInUser.name}`, 'success');
    navigate('/');
  };

  const handleGoogleRedirectSignIn = async () => {
    await dataService.signInWithGoogleRedirect();
  };

  const handleEmailSignIn = async (email: string, password: string) => {
    const signedInUser = await dataService.signInWithEmail(email, password);
    setUser(signedInUser);
    setWishlist(signedInUser.wishlist || []);
    if (signedInUser.emailVerified) {
      await loadOrders(signedInUser);
      notify(`Signed in as ${signedInUser.name}`, 'success');
    } else {
      notify('Please verify your email to unlock orders and saved settings.', 'error');
    }
    navigate('/');
  };

  const handleEmailSignUp = async (name: string, email: string, password: string, phone: string) => {
    const createdUser = await dataService.signUpWithEmail(name, email, password, phone);
    setUser(createdUser);
    setWishlist([]);
    notify('Account created! Please check your email to verify your address.', 'success');
    navigate('/');
  };

  const handlePasswordReset = async (email: string) => {
    await dataService.sendPasswordReset(email);
  };

  const handleResendVerification = async () => {
    setVerifyingEmail(true);
    try {
      await dataService.resendVerificationEmail();
      notify('Verification email sent. Please check your inbox and spam folder.', 'success');
    } catch (err) {
      console.error(err);
      notify('Could not send verification email right now. Please wait a minute and try again.', 'error');
    } finally {
      setVerifyingEmail(false);
    }
  };

  const handleRefreshVerification = async () => {
    setVerifyingEmail(true);
    try {
      const refreshed = await dataService.reloadCurrentUser();
      if (!refreshed) return;
      setUser(refreshed);
      setWishlist(refreshed.wishlist || []);
      if (refreshed.emailVerified) {
        await loadOrders(refreshed);
        notify('Email verified! Your account is now fully active.', 'success');
      } else {
        notify('Email is not verified yet. Please click the link in your inbox first.', 'error');
      }
    } catch (err) {
      console.error(err);
      notify('Failed to refresh verification status.', 'error');
    } finally {
      setVerifyingEmail(false);
    }
  };

  const handleUpdateProfile = (updatedUser: User) => {
    setUser(updatedUser);
    notify('Profile updated', 'success');
  };

  const handleLogout = async () => {
    try {
      await dataService.logout();
      setUser(null);
      setWishlist([]);
      setOrders([]);
      setCustomProjects([]);
      navigate('/');
    } catch (err) {
      console.error(err);
      notify('Failed to sign out', 'error');
    }
  };

  const handleToggleWishlist = async (product: Product) => {
    if (!user) {
      notify('Sign in to add to wishlist', 'error');
      return;
    }
    if (user.emailVerified === false) {
      notify('Please verify your email address before saving your wishlist.', 'error');
      return;
    }
    try {
      const updatedUser = await dataService.toggleWishlist(user, product.id);
      setUser(updatedUser);
      setWishlist(updatedUser.wishlist || []);
      const added = updatedUser.wishlist?.includes(product.id);
      notify(added ? 'Added to wishlist' : 'Removed from wishlist', 'success');
    } catch (err) {
      console.error(err);
      notify('Failed to update wishlist', 'error');
    }
  };

  const addToCart = (product: Product) => {
    setCart((prev) => {
      const existing = prev.find((i) => i.id === product.id);
      if (existing) {
        return prev.map((i) => (i.id === product.id ? { ...i, quantity: i.quantity + 1 } : i));
      }
      return [...prev, { ...product, quantity: 1 }];
    });
    notify('Added to cart', 'success');
  };

  const handleBuyNow = (product: Product) => {
    addToCart(product);
    navigate('/checkout');
  };

  const updateCartQty = (id: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((item) => {
          if (item.id === id) return { ...item, quantity: Math.max(0, item.quantity + delta) };
          return item;
        })
        .filter((i) => i.quantity > 0)
    );
  };

  const refreshData = useCallback(async () => {
    await Promise.all([loadProducts(), loadOrders(user), loadCustomProjects(user)]);
  }, [loadProducts, loadOrders, loadCustomProjects, user]);

  const handleCompleteCheckout = async (opts: {
    paymentMethod: 'ONLINE' | 'COD';
    paymentStatus: PaymentStatus;
    utrNumber?: string;
  }): Promise<Order | null> => {
    if (!user || !user.address) {
      notify('Please save your delivery address first.', 'error');
      navigate('/checkout');
      return null;
    }
    if (user.emailVerified === false) {
      notify('Please verify your email address before placing an order.', 'error');
      return null;
    }
    if (cart.length === 0) {
      navigate('/');
      return null;
    }
    const subtotal = cart.reduce((acc, item) => acc + item.price * item.quantity, 0);
    const fees = cart.reduce((acc, item) => {
      if (opts.paymentMethod === 'COD') return acc + (item.codFee || 0) * item.quantity;
      return acc + (item.onlineFee || 0) * item.quantity;
    }, 0);
    const total = subtotal + fees;

    const created = await dataService.placeOrder({
      userId: user.id,
      userName: user.name,
      items: cart.map((item) => ({
        id: item.id,
        name: item.name,
        price: item.price,
        quantity: item.quantity,
        images: item.images,
      })),
      totalAmount: total,
      paymentMethod: opts.paymentMethod,
      paymentStatus: opts.paymentStatus,
      utrNumber: opts.utrNumber,
      paymentSubmittedAt:
        opts.paymentMethod === 'ONLINE' && opts.paymentStatus === 'PENDING_VERIFICATION'
          ? new Date().toISOString()
          : undefined,
      date: new Date().toISOString(),
      deliveryAddress: user.address,
      contactNumber: user.address.phone,
    });

    await loadOrders(user);
    if (opts.paymentMethod === 'ONLINE' && opts.paymentStatus === 'PENDING_VERIFICATION') {
      notify('Order placed! Payment submitted and pending admin verification.', 'success');
    } else if (opts.paymentMethod === 'ONLINE') {
      notify('Order saved! Complete your UPI payment anytime from My Orders.', 'success');
    } else {
      notify('Order placed successfully!', 'success');
    }
    navigate(`/order-confirmation/${created.id}`);
    setCart([]);
    return created;
  };

  const handleSubmitOrderPayment = async (orderId: string, utrNumber?: string) => {
    await dataService.submitOrderPayment(orderId, utrNumber);
    await loadOrders(user);
    notify('Payment submitted! Pending verification from admin.', 'success');
  };

  const handleCancelOrder = async (orderId: string, reason: string) => {
    try {
      await dataService.cancelOrder(orderId, reason, 'user');
      notify('Order cancelled. Reason sent to admin.', 'success');
    } catch (err) {
      console.error(err);
      // Re-sync orders immediately so stale "Cancel" buttons disappear if status changed on admin side
      await loadOrders(user);
      const msg =
        err instanceof Error && err.message && !err.message.trim().startsWith('{')
          ? err.message
          : 'Could not cancel this order. Only pending orders can be cancelled (and updated Firestore rules must be deployed).';
      notify(msg, 'error');
      throw new Error(msg);
    }
  };

  const handleCancelCustomProject = async (requestId: string, reason: string) => {
    try {
      await dataService.cancelCustomProject(requestId, reason, 'user');
      notify('Project request cancelled. Reason sent to admin.', 'success');
    } catch (err) {
      console.error(err);
      await loadCustomProjects(user);
      const msg =
        err instanceof Error && err.message && !err.message.trim().startsWith('{')
          ? err.message
          : 'Could not cancel this project request right now (please ensure updated Firestore rules are deployed).';
      notify(msg, 'error');
      throw new Error(msg);
    }
  };

  const handleViewProduct = (p: Product) => {
    navigate(`/product/${p.id}`);
  };

  return (
    <div className={`flex flex-col min-h-screen ${isAdminView ? 'bg-slate-100/70' : 'bg-gray-50'}`}>
      {notification && (
        <NotificationToast 
          message={notification.message} 
          type={notification.type} 
          onClose={() => setNotification(null)} 
        />
      )}
      
      {isAdminView ? (
        <AdminTopBar user={user} onLogout={handleLogout} />
      ) : (
        <>
          <Navbar 
            cartCount={cart.reduce((a, b) => a + b.quantity, 0)} 
            wishlistCount={wishlist.length}
            user={user} 
            onLogout={handleLogout}
            isVisible={isNavbarVisible}
          />
          {/* Spacer matching fixed navbar height so content never sits underneath */}
          <div className="h-14 md:h-16 shrink-0" aria-hidden="true" />
        </>
      )}

      {user && user.emailVerified === false && (
        <div className="bg-amber-50 border-b border-amber-200 px-4 py-3">
          <div className="max-w-[1600px] mx-auto flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-sm text-amber-900">
            <span>
              Please verify <strong>{user.email}</strong> to place orders and save your profile.
            </span>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleResendVerification}
                disabled={verifyingEmail}
                className="px-3 py-1.5 rounded-lg bg-white border border-amber-300 text-amber-900 font-semibold text-xs hover:bg-amber-100 transition disabled:opacity-50"
              >
                Resend Email
              </button>
              <button
                type="button"
                onClick={handleRefreshVerification}
                disabled={verifyingEmail}
                className="px-3 py-1.5 rounded-lg bg-amber-600 text-white font-semibold text-xs hover:bg-amber-700 transition disabled:opacity-50"
              >
                I&apos;ve Verified
              </button>
            </div>
          </div>
        </div>
      )}

      <main className="flex-grow">
        {!authReady || loadingProducts ? (
          <div className="py-24 text-center text-gray-500">Loading store...</div>
        ) : productsError && products.length === 0 ? (
          <div className="max-w-md mx-auto py-24 px-4 text-center">
            <div className="bg-white border border-red-100 rounded-2xl p-8 shadow-sm">
              <h2 className="text-xl font-bold text-slate-900 mb-2">Unable to Load Store</h2>
              <p className="text-sm text-gray-600 mb-6">{productsError}</p>
              <button
                type="button"
                onClick={() => void loadProducts()}
                className="bg-slate-900 hover:bg-slate-800 text-white px-6 py-2.5 rounded-lg font-bold text-sm transition"
              >
                Retry
              </button>
            </div>
          </div>
        ) : (
        <div key={location.pathname} className="animate-view-enter">
        <Routes>
          <Route path="/" element={
            <HomePage
                products={products}
                wishlist={wishlist}
                reviewRatings={reviewRatings}
                onAddToCart={addToCart}
                onBuyNow={handleBuyNow}
                onViewProduct={handleViewProduct}
                onToggleWishlist={handleToggleWishlist}
                onOpenProjectInquiry={() => setIsInquiryOpen(true)}
                isNavbarVisible={isNavbarVisible}
            />
          } />
          <Route path="/product/:id" element={
            <ProductDetailPage
                allProducts={products}
                wishlist={wishlist}
                user={user}
                orders={orders}
                reviewRatings={reviewRatings}
                onReviewStatsChange={handleReviewStatsChange}
                onNotify={notify}
                onAddToCart={addToCart}
                onBuyNow={handleBuyNow}
                onViewProduct={handleViewProduct}
                onToggleWishlist={handleToggleWishlist}
            />
          } />
          <Route path="/wishlist" element={
            <WishlistPage 
                products={products} 
                wishlist={wishlist} 
                reviewRatings={reviewRatings}
                onAddToCart={addToCart} 
                onBuyNow={handleBuyNow} 
                onViewProduct={handleViewProduct}
                onToggleWishlist={handleToggleWishlist}
            />
          } />
          <Route path="/cart" element={<CartPage cart={cart} updateQty={updateCartQty} />} />
          <Route path="/checkout" element={
              user ? <CheckoutPage cart={cart} user={user} onUpdateUser={handleUpdateProfile} onNotify={notify} /> : <Navigate to="/login" />
          } />
          <Route path="/payment" element={
              user ? (
                <OrderPaymentPage
                  cart={cart}
                  user={user}
                  orders={user.role === 'admin' ? orders : orders.filter(o => o.userId === user.id)}
                  emailVerified={user.emailVerified !== false}
                  onCompleteCheckout={handleCompleteCheckout}
                  onSubmitPayment={handleSubmitOrderPayment}
                  onNotify={notify}
                />
              ) : <Navigate to="/login" />
          } />
          <Route path="/payment/:id" element={
              user ? (
                <OrderPaymentPage
                  orders={user.role === 'admin' ? orders : orders.filter(o => o.userId === user.id)}
                  emailVerified={user.emailVerified !== false}
                  onSubmitPayment={handleSubmitOrderPayment}
                  onNotify={notify}
                />
              ) : <Navigate to="/login" />
          } />
          <Route path="/order-confirmation/:id" element={
              user ? <OrderSuccessPage orders={user.role === 'admin' ? orders : orders.filter(o => o.userId === user.id)} /> : <Navigate to="/login" />
          } />
          <Route path="/orders" element={
              user ? (
                <OrderHistoryPage
                  orders={user.role === 'admin' ? orders : orders.filter(o => o.userId === user.id)}
                  customProjects={user.role === 'admin' ? customProjects : customProjects.filter(p => p.userId === user.id)}
                  emailVerified={user.emailVerified !== false}
                  onCancel={handleCancelOrder}
                  onCancelProject={handleCancelCustomProject}
                  onOpenProjectInquiry={() => setIsInquiryOpen(true)}
                  onNotify={notify}
                />
              ) : <Navigate to="/login" />
          } />
          <Route path="/order/:id" element={
              user ? (
                <OrderDetailPage
                  orders={user.role === 'admin' ? orders : orders.filter(o => o.userId === user.id)}
                  emailVerified={user.emailVerified !== false}
                  onCancel={handleCancelOrder}
                  onNotify={notify}
                />
              ) : <Navigate to="/login" />
          } />
          <Route path="/profile" element={
            user ? <ProfilePage user={user} onUpdate={handleUpdateProfile} /> : <Navigate to="/login" />
          } />
          <Route path="/ideas" element={<IdeasPage />} />
          <Route path="/login" element={
            user ? (
              <Navigate to="/" />
            ) : (
              <LoginPage
                onGoogleSignIn={handleGoogleSignIn}
                onGoogleRedirectSignIn={handleGoogleRedirectSignIn}
                onEmailSignIn={handleEmailSignIn}
                onEmailSignUp={handleEmailSignUp}
                onPasswordReset={handlePasswordReset}
              />
            )
          } />
          <Route path="/register" element={
            user ? (
              <Navigate to="/" />
            ) : (
              <RegisterPage
                onGoogleSignIn={handleGoogleSignIn}
                onGoogleRedirectSignIn={handleGoogleRedirectSignIn}
                onEmailSignIn={handleEmailSignIn}
                onEmailSignUp={handleEmailSignUp}
                onPasswordReset={handlePasswordReset}
              />
            )
          } />
          <Route path="/admin" element={
            user?.role === 'admin' ? (
              <AdminDashboard
                products={products}
                orders={orders}
                customProjects={customProjects}
                onRefresh={refreshData}
                onNotify={notify}
              />
            ) : (
              <div className="max-w-md mx-auto py-24 px-4 text-center">
                <div className="bg-white border border-slate-200 rounded-2xl p-8 shadow-sm">
                  <h2 className="text-xl font-bold text-slate-900 mb-2">Access Denied</h2>
                  <p className="text-sm text-slate-500 mb-6">Administrator privileges are required to view this console.</p>
                  <Link
                    to="/"
                    className="inline-block bg-slate-900 hover:bg-slate-800 text-white px-5 py-2.5 rounded-lg font-bold text-sm transition"
                  >
                    Back to Store
                  </Link>
                </div>
              </div>
            )
          } />
        </Routes>
        </div>
        )}
      </main>

      {!isAdminView && (
        <Footer
          onOpenProjectInquiry={() => setIsInquiryOpen(true)}
          onStartTour={() => {
            if (location.pathname !== '/') {
              navigate('/');
              window.setTimeout(() => setIntroTourOpen(true), 350);
            } else {
              setIntroTourOpen(true);
            }
          }}
        />
      )}

      {!isAdminView && (
        <ProjectInquiryWidget
          isOpen={isInquiryOpen}
          onOpen={() => setIsInquiryOpen(true)}
          onClose={() => setIsInquiryOpen(false)}
          user={user}
          contactEmail={contactEmail}
          showLauncher={location.pathname === '/' || location.pathname === '/ideas'}
          onNotify={notify}
        />
      )}

      {!isAdminView && (
        <SiteIntroTour
          open={introTourOpen}
          onClose={() => setIntroTourOpen(false)}
        />
      )}
    </div>
  );
};

const App: React.FC = () => {
  return (
    <ErrorBoundary>
      <ButtonThemesProvider>
        <Router>
          <RouteSeoManager />
          <AppContent />
        </Router>
      </ButtonThemesProvider>
    </ErrorBoundary>
  );
};

export default App;
