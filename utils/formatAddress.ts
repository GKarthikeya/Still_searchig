import { Address } from '../types';

export function hasGeoCoordinates(addr?: Address | string | null): addr is Address & { latitude: number; longitude: number } {
  if (!addr || typeof addr === 'string') return false;
  return (
    typeof addr.latitude === 'number' &&
    Number.isFinite(addr.latitude) &&
    typeof addr.longitude === 'number' &&
    Number.isFinite(addr.longitude)
  );
}

export function formatCoordinates(lat: number, lng: number): string {
  return `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
}

export function getMapsUrl(lat: number, lng: number): string {
  return `https://www.google.com/maps?q=${encodeURIComponent(`${lat},${lng}`)}`;
}

/** Formats street address lines without name/phone */
export function formatAddressLines(addr?: Address | string | null): string {
  if (!addr) return 'N/A';
  if (typeof addr === 'string') return addr;
  const parts: string[] = [];
  if (addr.roomNumber?.trim()) parts.push(addr.roomNumber.trim());
  if (addr.hostelBlock?.trim()) parts.push(addr.hostelBlock.trim());
  if (addr.landmark?.trim()) parts.push(`Near ${addr.landmark.trim()}`);
  const cityPin = [addr.city?.trim(), addr.pincode?.trim()].filter(Boolean).join(' - ');
  if (cityPin) parts.push(cityPin);
  return parts.length > 0 ? parts.join(', ') : 'N/A';
}

/** Formats full single-line address with recipient name */
export function formatFullAddress(addr?: Address | string | null, includePhone = false): string {
  if (!addr) return 'N/A';
  if (typeof addr === 'string') return addr;
  const lines = formatAddressLines(addr);
  const head = addr.fullName?.trim() ? `${addr.fullName.trim()}, ${lines}` : lines;
  if (includePhone && addr.phone?.trim()) {
    return `${head}\nPhone: ${addr.phone.trim()}`;
  }
  return head;
}
