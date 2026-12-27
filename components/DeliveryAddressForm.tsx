import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Address } from '../types';
import { formatCoordinates, getMapsUrl, hasGeoCoordinates } from '../utils/formatAddress';
import { validateIndianMobile } from '../utils/phoneValidation';

interface DeliveryAddressFormProps {
  value: Address;
  onChange: (next: Address) => void;
  onSubmit: (normalized: Address) => Promise<void>;
  submitLabel?: string;
  savingLabel?: string;
  saving?: boolean;
  externalError?: string | null;
}

interface NominatimAddress {
  house_number?: string;
  road?: string;
  neighbourhood?: string;
  suburb?: string;
  quarter?: string;
  residential?: string;
  village?: string;
  town?: string;
  city?: string;
  county?: string;
  state_district?: string;
  state?: string;
  postcode?: string;
}

interface NominatimResponse {
  display_name?: string;
  address?: NominatimAddress;
  lat?: string;
  lon?: string;
}

type ModalView = 'closed' | 'prompt' | 'locating' | 'denied' | 'policy_blocked' | 'error' | 'search';

function extractAddressFields(
  base: Address,
  lat: number,
  lng: number,
  addr?: NominatimAddress,
  displayName?: string
): Address {
  let nextStreet = base.hostelBlock;
  let nextCity = base.city || '';
  let nextPincode = base.pincode || '';
  let nextLandmark = base.landmark || '';
  const nextLocationText = displayName ? displayName.slice(0, 240) : `${lat.toFixed(5)}, ${lng.toFixed(5)}`;

  if (addr) {
    const streetParts = [
      addr.road,
      addr.neighbourhood || addr.suburb || addr.quarter || addr.residential,
    ].filter((p): p is string => Boolean(p && p.trim()));
    if (streetParts.length > 0) {
      nextStreet = streetParts.join(', ').slice(0, 160);
    }
    const detectedCity = addr.city || addr.town || addr.village || addr.state_district || addr.county || '';
    if (detectedCity) nextCity = detectedCity.slice(0, 80);
    if (addr.postcode) nextPincode = addr.postcode.replace(/\D/g, '').slice(0, 12);
    if (!nextLandmark && addr.suburb && streetParts[0] && addr.suburb !== streetParts[0]) {
      nextLandmark = addr.suburb.slice(0, 120);
    }
  }

  return {
    ...base,
    hostelBlock: nextStreet,
    city: nextCity || undefined,
    pincode: nextPincode || undefined,
    landmark: nextLandmark || undefined,
    latitude: Number(lat.toFixed(6)),
    longitude: Number(lng.toFixed(6)),
    locationText: nextLocationText,
  };
}

async function reverseGeocode(lat: number, lng: number): Promise<NominatimResponse | null> {
  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 7000);
    const res = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=json&lat=${encodeURIComponent(String(lat))}&lon=${encodeURIComponent(String(lng))}&zoom=18&addressdetails=1`,
      {
        signal: controller.signal,
        headers: { Accept: 'application/json' },
      }
    );
    window.clearTimeout(timer);
    if (!res.ok) return null;
    return (await res.json()) as NominatimResponse;
  } catch {
    return null;
  }
}

export const DeliveryAddressForm: React.FC<DeliveryAddressFormProps> = ({
  value,
  onChange,
  onSubmit,
  submitLabel = 'Save & Use This Address',
  savingLabel = 'Saving...',
  saving = false,
  externalError = null,
}) => {
  const [modalView, setModalView] = useState<ModalView>('closed');
  const [locStatus, setLocStatus] = useState<{ text: string; tone: 'neutral' | 'error' } | null>(null);
  const [locErrorDetail, setLocErrorDetail] = useState<string>('');
  const [validationError, setValidationError] = useState<string | null>(null);
  const [locatingStage, setLocatingStage] = useState<'permission' | 'gps' | 'address'>('permission');
  const [showManualFields, setShowManualFields] = useState(false);

  // Search-area fallback state inside modal
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<NominatimResponse[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (modalView === 'closed') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setModalView('closed');
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [modalView]);

  useEffect(() => {
    if (modalView === 'search') {
      window.setTimeout(() => searchInputRef.current?.focus(), 60);
    }
  }, [modalView]);

  const applyCoordinates = async (lat: number, lng: number) => {
    setLocatingStage('address');
    const data = await reverseGeocode(lat, lng);
    const next = extractAddressFields(value, lat, lng, data?.address, data?.display_name);
    onChange(next);
    setShowManualFields(false);
    setModalView('closed');
    setLocStatus({
      text: 'Current location attached. Just verify your name and mobile number to save.',
      tone: 'neutral',
    });
  };

  const handleGeolocationFailure = (err: GeolocationPositionError) => {
    const rawMsg = (err.message || '').toLowerCase();
    if (rawMsg.includes('permissions policy') || rawMsg.includes('disabled in this document')) {
      setLocErrorDetail(
        'Direct GPS popups are available when opened in a standalone browser tab. You can search your exact area right here below.'
      );
      setModalView('search');
      return;
    }
    if (err.code === err.PERMISSION_DENIED) {
      setLocErrorDetail(
        'Location access is blocked for this site. Please allow Location in your browser settings, then tap Try Again.'
      );
      setModalView('denied');
      return;
    }
    if (err.code === err.TIMEOUT) {
      setLocErrorDetail('Detecting your GPS location timed out. Please move near a window or search your area below.');
      setModalView('error');
      return;
    }
    setLocErrorDetail('Your device could not determine a location right now. Please try again or search your area below.');
    setModalView('error');
  };

  const requestBrowserLocation = () => {
    setLocStatus(null);
    setLocErrorDetail('');

    if (!navigator.geolocation) {
      setLocErrorDetail('Location services are not supported in this browser. You can search your area below.');
      setModalView('error');
      return;
    }

    setModalView('locating');
    setLocatingStage('permission');

    // Attempt 1: High-accuracy GPS inside the user click gesture so the native permission prompt fires immediately
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLocatingStage('gps');
        void applyCoordinates(position.coords.latitude, position.coords.longitude);
      },
      (err) => {
        const rawMsg = (err.message || '').toLowerCase();
        // Do not retry if user denied or permissions policy blocked
        if (
          err.code === err.PERMISSION_DENIED ||
          rawMsg.includes('permissions policy') ||
          rawMsg.includes('disabled in this document')
        ) {
          handleGeolocationFailure(err);
          return;
        }
        // Attempt 2: Automatic fallback to faster network / Wi-Fi positioning
        setLocatingStage('gps');
        navigator.geolocation.getCurrentPosition(
          (fallbackPosition) => {
            void applyCoordinates(fallbackPosition.coords.latitude, fallbackPosition.coords.longitude);
          },
          (fallbackErr) => {
            handleGeolocationFailure(fallbackErr);
          },
          { enableHighAccuracy: false, timeout: 12000, maximumAge: 300000 }
        );
      },
      { enableHighAccuracy: true, timeout: 9000, maximumAge: 0 }
    );
  };

  const handleOpenLocationFlow = async () => {
    setLocStatus(null);
    setLocErrorDetail('');

    if (!navigator.geolocation) {
      setLocErrorDetail('Location services are not supported in this browser. You can search your area below.');
      setModalView('error');
      return;
    }

    // If permission was already granted, fetch immediately without showing an extra popup
    if (navigator.permissions && typeof navigator.permissions.query === 'function') {
      try {
        const status = await navigator.permissions.query({ name: 'geolocation' });
        if (status.state === 'granted') {
          requestBrowserLocation();
          return;
        }
        if (status.state === 'denied') {
          setLocErrorDetail(
            'Location permission is currently turned off for this site in your browser settings.'
          );
          setModalView('denied');
          return;
        }
      } catch {
        // Fallback to showing the professional pre-permission prompt modal
      }
    }

    setModalView('prompt');
  };

  const handleSearchArea = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    if (q.length < 3) {
      setSearchError('Enter at least 3 characters (area, street, city, or PIN code).');
      return;
    }
    setSearchError(null);
    setSearching(true);
    try {
      const controller = new AbortController();
      const timer = window.setTimeout(() => controller.abort(), 8000);
      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&addressdetails=1&countrycodes=in&limit=5&q=${encodeURIComponent(q)}`,
        {
          signal: controller.signal,
          headers: { Accept: 'application/json' },
        }
      );
      window.clearTimeout(timer);
      if (!res.ok) throw new Error('Search failed');
      const data = (await res.json()) as NominatimResponse[];
      setSearchResults(data);
      if (data.length === 0) {
        setSearchError('No matching locations found. Try adding your city or PIN code.');
      }
    } catch {
      setSearchError('Could not search right now. Please enter your address manually.');
    } finally {
      setSearching(false);
    }
  };

  const handleSelectSearchResult = (item: NominatimResponse) => {
    const lat = Number(item.lat);
    const lng = Number(item.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
    const next = extractAddressFields(value, lat, lng, item.address, item.display_name);
    onChange(next);
    setShowManualFields(false);
    setModalView('closed');
    setSearchResults([]);
    setSearchQuery('');
    setLocStatus({
      text: 'Selected location attached. Just verify your name and mobile number to save.',
      tone: 'neutral',
    });
  };

  const handleClearLocation = () => {
    setLocStatus(null);
    setShowManualFields(true);
    onChange({
      ...value,
      latitude: undefined,
      longitude: undefined,
      locationText: undefined,
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setValidationError(null);
    const phoneCheck = validateIndianMobile(value.phone);
    if (!phoneCheck.valid) {
      setValidationError(phoneCheck.error || 'Please enter a valid 10-digit Indian mobile number.');
      return;
    }
    const cleanPincode = (value.pincode || '').trim();
    if (cleanPincode && !/^\d{6}$/.test(cleanPincode)) {
      setValidationError('Please enter a valid 6-digit PIN code (or leave it blank).');
      return;
    }
    const locationAttached = hasGeoCoordinates(value);
    const resolvedRoom = value.roomNumber.trim() || (locationAttached ? 'Pinned Location' : '');
    const resolvedStreet =
      value.hostelBlock.trim() ||
      (locationAttached ? (value.locationText || 'Current GPS Location').trim().slice(0, 160) : '');
    if (!resolvedRoom || !resolvedStreet) {
      setShowManualFields(true);
      setValidationError('Please enter your delivery address or tap Use Current Location.');
      return;
    }
    const normalized: Address = {
      fullName: value.fullName.trim(),
      roomNumber: resolvedRoom,
      hostelBlock: resolvedStreet,
      phone: phoneCheck.normalized,
      landmark: value.landmark?.trim() || undefined,
      city: value.city?.trim() || undefined,
      pincode: cleanPincode || undefined,
      latitude: value.latitude,
      longitude: value.longitude,
      locationText: value.locationText?.trim() || undefined,
    };
    await onSubmit(normalized);
  };

  const displayError = validationError || externalError;
  const hasCoords = hasGeoCoordinates(value);
  const locating = modalView === 'locating';

  const renderLocationModal = () => {
    if (modalView === 'closed' || typeof document === 'undefined') return null;

    return createPortal(
      <div
        className="fixed inset-0 z-[130] bg-slate-900/50 backdrop-blur-[2px] flex items-center justify-center p-4 animate-fade-in"
        role="dialog"
        aria-modal="true"
        aria-labelledby="location-modal-title"
        onClick={(e) => {
          if (e.target === e.currentTarget && modalView !== 'locating') {
            setModalView('closed');
          }
        }}
      >
        <div className="bg-white border border-slate-200 rounded-2xl shadow-xl w-full max-w-md overflow-hidden">
          {/* Header */}
          <div className="px-6 pt-6 pb-4 flex items-start justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-slate-900 text-white flex items-center justify-center shrink-0">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} className="w-5 h-5">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 21s-6-5.686-6-10a6 6 0 1112 0c0 4.314-6 10-6 10z" />
                  <circle cx="12" cy="11" r="2.2" />
                </svg>
              </div>
              <div>
                <h3 id="location-modal-title" className="text-base font-bold text-slate-900">
                  {modalView === 'prompt' && 'Allow Location Access'}
                  {modalView === 'locating' && 'Detecting Your Location'}
                  {modalView === 'denied' && 'Location Permission Blocked'}
                  {modalView === 'policy_blocked' && 'Enable GPS Access'}
                  {modalView === 'error' && 'Unable to Detect Location'}
                  {modalView === 'search' && 'Search Your Area'}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {modalView === 'prompt' && 'Used only to auto-fill your delivery address accurately.'}
                  {modalView === 'locating' &&
                    (locatingStage === 'permission'
                      ? 'Click "Allow" on the browser notification to continue.'
                      : locatingStage === 'gps'
                      ? 'Finding your exact GPS coordinates...'
                      : 'Fetching your street address and PIN code...')}
                  {modalView === 'denied' && 'Follow the quick steps below or search your area.'}
                  {modalView === 'policy_blocked' && 'Search your area below to pin your delivery location.'}
                  {modalView === 'error' && 'Try again or choose your area from search.'}
                  {modalView === 'search' && 'Find your street, locality, city, or PIN code.'}
                </p>
              </div>
            </div>
            {modalView !== 'locating' && (
              <button
                type="button"
                onClick={() => setModalView('closed')}
                className="p-1.5 rounded-lg text-red-500 hover:text-red-700 hover:bg-red-50 transition"
                aria-label="Close"
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} className="w-4 h-4">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            )}
          </div>

          {/* Body */}
          <div className="px-6 pb-6">
            {modalView === 'prompt' && (
              <div className="space-y-4">
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 text-xs text-slate-600 space-y-1.5">
                  <div className="font-semibold text-slate-900">What happens next:</div>
                  <p>1. Tap <span className="font-semibold text-slate-900">Allow Location</span> below.</p>
                  <p>2. Select <span className="font-semibold text-slate-900">Allow</span> in your browser&apos;s permission popup.</p>
                  <p>3. Your street, city, PIN code, and map pin will auto-fill.</p>
                </div>
                <div className="flex flex-col sm:flex-row gap-2.5">
                  <button
                    type="button"
                    onClick={requestBrowserLocation}
                    className="flex-1 bg-slate-900 hover:bg-slate-800 text-white py-2.5 px-4 rounded-xl text-sm font-bold transition shadow-sm"
                  >
                    Allow Location
                  </button>
                  <button
                    type="button"
                    onClick={() => setModalView('search')}
                    className="px-4 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-sm font-semibold transition"
                  >
                    Search Area
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => setModalView('closed')}
                  className="w-full py-2 rounded-lg text-xs font-bold text-red-600 hover:text-red-700 hover:bg-red-50 transition"
                >
                  Cancel
                </button>
              </div>
            )}

            {modalView === 'locating' && (
              <div className="py-6 flex flex-col items-center gap-3 text-center">
                <div className="w-9 h-9 rounded-full border-[2.5px] border-slate-200 border-t-slate-900 animate-spin" />
                <p className="text-sm font-semibold text-slate-800">
                  {locatingStage === 'permission' && 'Waiting for location permission...'}
                  {locatingStage === 'gps' && 'Locating your position...'}
                  {locatingStage === 'address' && 'Resolving delivery address...'}
                </p>
                <button
                  type="button"
                  onClick={() => setModalView('search')}
                  className="mt-2 text-xs font-semibold text-slate-500 hover:text-slate-900 underline"
                >
                  Search area instead
                </button>
              </div>
            )}

            {(modalView === 'denied' || modalView === 'policy_blocked' || modalView === 'error') && (
              <div className="space-y-4">
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 text-xs text-slate-600 space-y-2">
                  <p className="text-slate-800 font-medium">{locErrorDetail}</p>
                  {modalView === 'denied' && (
                    <div className="pt-2 border-t border-slate-200 space-y-1 text-slate-600">
                      <div className="font-semibold text-slate-800">How to allow location:</div>
                      <p>• Click the <span className="font-semibold">lock / site settings icon</span> in your browser address bar.</p>
                      <p>• Set <span className="font-semibold">Location</span> to <span className="font-semibold">Allow</span>.</p>
                      <p>• Tap <span className="font-semibold">Try Again</span> below.</p>
                    </div>
                  )}
                </div>
                <div className="flex flex-col sm:flex-row gap-2.5">
                  <button
                    type="button"
                    onClick={requestBrowserLocation}
                    className="flex-1 bg-slate-900 hover:bg-slate-800 text-white py-2.5 px-4 rounded-xl text-sm font-bold transition shadow-sm"
                  >
                    Try Again
                  </button>
                  <button
                    type="button"
                    onClick={() => setModalView('search')}
                    className="flex-1 px-4 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-900 text-sm font-bold transition"
                  >
                    Search Area
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => setModalView('closed')}
                  className="w-full py-2 rounded-lg text-xs font-bold text-red-600 hover:text-red-700 hover:bg-red-50 transition"
                >
                  Cancel
                </button>
              </div>
            )}

            {modalView === 'search' && (
              <div className="space-y-3">
                <form onSubmit={(e) => void handleSearchArea(e)} className="flex gap-2">
                  <input
                    ref={searchInputRef}
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="e.g. Indiranagar, Bengaluru or 500001"
                    className="input-primary text-sm flex-1"
                  />
                  <button
                    type="submit"
                    disabled={searching}
                    className="bg-slate-900 hover:bg-slate-800 text-white px-4 py-2 rounded-lg text-xs font-bold transition shrink-0 disabled:opacity-60"
                  >
                    {searching ? 'Finding...' : 'Find'}
                  </button>
                </form>

                {searchError && (
                  <p className="text-xs text-red-600 font-medium">{searchError}</p>
                )}

                {searchResults.length > 0 && (
                  <div className="max-h-56 overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-xl bg-white">
                    {searchResults.map((item, idx) => (
                      <button
                        key={`${item.lat}-${item.lon}-${idx}`}
                        type="button"
                        onClick={() => handleSelectSearchResult(item)}
                        className="w-full px-3.5 py-2.5 text-left hover:bg-slate-50 transition flex items-start gap-2.5"
                      >
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} className="w-4 h-4 text-slate-400 mt-0.5 shrink-0">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M12 21s-6-5.686-6-10a6 6 0 1112 0c0 4.314-6 10-6 10z" />
                          <circle cx="12" cy="11" r="2" />
                        </svg>
                        <span className="text-xs text-slate-700 leading-snug line-clamp-2">
                          {item.display_name}
                        </span>
                      </button>
                    ))}
                  </div>
                )}

                <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={requestBrowserLocation}
                    className="text-xs font-semibold text-slate-800 underline hover:text-slate-950"
                  >
                    Use GPS instead
                  </button>
                  <button
                    type="button"
                    onClick={() => setModalView('closed')}
                    className="px-3 py-1 rounded-lg text-xs font-bold text-red-600 hover:text-red-700 hover:bg-red-50 border border-red-200 transition"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>,
      document.body
    );
  };

  return (
    <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4 animate-fade-in">
      {renderLocationModal()}

      {/* Use Current Location action bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 p-3 rounded-xl bg-slate-50 border border-slate-200">
        <div className="min-w-0">
          <div className="text-xs font-bold text-slate-900">Detect delivery location</div>
          <div className="text-[11px] text-slate-500">
            Grant location permission or search your area to auto-fill details.
          </div>
        </div>
        <button
          type="button"
          onClick={() => void handleOpenLocationFlow()}
          disabled={locating || saving}
          className="inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 text-slate-900 text-xs font-bold transition shrink-0 disabled:opacity-60"
        >
          {locating ? (
            <>
              <span className="w-3.5 h-3.5 border-2 border-slate-300 border-t-slate-900 rounded-full animate-spin" />
              <span>Detecting...</span>
            </>
          ) : (
            <>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} className="w-3.5 h-3.5">
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 21s-6-5.686-6-10a6 6 0 1112 0c0 4.314-6 10-6 10z" />
                <circle cx="12" cy="11" r="2.2" />
              </svg>
              <span>{hasCoords ? 'Update Current Location' : 'Use Current Location'}</span>
            </>
          )}
        </button>
      </div>

      {hasCoords && (
        <div className="flex items-start justify-between gap-3 px-3.5 py-3 rounded-xl bg-slate-50 border border-slate-200 text-xs">
          <div className="min-w-0 space-y-1">
            <div className="font-bold text-slate-900">Pinned Delivery Location</div>
            <div className="text-slate-600 leading-relaxed">
              {value.locationText || value.hostelBlock || 'Current GPS location attached'}
            </div>
            <div className="text-[11px] text-slate-500 font-mono flex flex-wrap items-center gap-2.5 pt-0.5">
              <span>{formatCoordinates(value.latitude, value.longitude)}</span>
              <a
                href={getMapsUrl(value.latitude, value.longitude)}
                target="_blank"
                rel="noopener noreferrer"
                className="font-sans font-semibold text-slate-900 underline hover:text-slate-700"
              >
                Preview Map
              </a>
              <button
                type="button"
                onClick={() => setShowManualFields((prev) => !prev)}
                className="font-sans font-semibold text-slate-700 underline hover:text-slate-950"
              >
                {showManualFields ? 'Hide details' : 'Edit details'}
              </button>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClearLocation}
            className="px-2.5 py-1 rounded-lg bg-red-50 hover:bg-red-100 border border-red-200 text-[11px] font-bold text-red-600 hover:text-red-700 transition shrink-0"
          >
            Remove
          </button>
        </div>
      )}

      {locStatus && (
        <div
          className={`text-xs font-medium px-3 py-2 rounded-lg border ${
            locStatus.tone === 'error'
              ? 'bg-red-50 border-red-200 text-red-700'
              : 'bg-slate-50 border-slate-200 text-slate-600'
          }`}
        >
          {locStatus.text}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="md:col-span-2">
          <label className="block text-xs font-bold text-slate-500 uppercase tracking-wide mb-1">
            Full Name
          </label>
          <input
            required
            maxLength={120}
            className="input-primary"
            placeholder="e.g. Rahul Sharma"
            value={value.fullName}
            onChange={(e) => onChange({ ...value, fullName: e.target.value })}
          />
        </div>

        {(!hasCoords || showManualFields) && (
          <>
            <div>
              <label className="block text-xs font-bold text-slate-500 uppercase tracking-wide mb-1">
                House / Flat / Building No.
              </label>
              <input
                required={!hasCoords}
                maxLength={80}
                className="input-primary"
                placeholder="e.g. Flat 204, 2nd Floor"
                value={value.roomNumber}
                onChange={(e) => onChange({ ...value, roomNumber: e.target.value })}
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-500 uppercase tracking-wide mb-1">
                Street Address / Area
              </label>
              <input
                required={!hasCoords}
                maxLength={160}
                className="input-primary"
                placeholder="e.g. MG Road, Indiranagar"
                value={value.hostelBlock}
                onChange={(e) => onChange({ ...value, hostelBlock: e.target.value })}
              />
            </div>

            <div className="md:col-span-2">
              <label className="block text-xs font-bold text-slate-500 uppercase tracking-wide mb-1">
                Landmark <span className="font-normal normal-case text-slate-400">(Optional)</span>
              </label>
              <input
                maxLength={120}
                className="input-primary"
                placeholder="e.g. Near Metro Station, Opposite Main Park"
                value={value.landmark || ''}
                onChange={(e) => onChange({ ...value, landmark: e.target.value })}
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-500 uppercase tracking-wide mb-1">
                City <span className="font-normal normal-case text-slate-400">(Optional)</span>
              </label>
              <input
                maxLength={80}
                className="input-primary"
                placeholder="e.g. Hyderabad"
                value={value.city || ''}
                onChange={(e) => onChange({ ...value, city: e.target.value })}
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-500 uppercase tracking-wide mb-1">
                PIN Code <span className="font-normal normal-case text-slate-400">(Optional)</span>
              </label>
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                className="input-primary font-mono"
                placeholder="e.g. 500001"
                value={value.pincode || ''}
                onChange={(e) => onChange({ ...value, pincode: e.target.value.replace(/\D/g, '').slice(0, 6) })}
              />
            </div>
          </>
        )}

        <div className="md:col-span-2">
          <label className="block text-xs font-bold text-slate-500 uppercase tracking-wide mb-1">
            Mobile Number
          </label>
          <input
            required
            type="tel"
            inputMode="tel"
            maxLength={18}
            placeholder="+91 98765 43210"
            className="input-primary"
            value={value.phone}
            onChange={(e) => onChange({ ...value, phone: e.target.value })}
          />
        </div>
      </div>

      {displayError && (
        <div className="text-xs text-red-600 font-semibold">{displayError}</div>
      )}

      <button
        type="submit"
        disabled={saving || locating}
        className="w-full sm:w-auto bg-slate-900 text-white px-6 py-2.5 rounded-lg font-bold text-sm hover:bg-slate-800 transition shadow-sm disabled:opacity-50"
      >
        {saving ? savingLabel : submitLabel}
      </button>
    </form>
  );
};
