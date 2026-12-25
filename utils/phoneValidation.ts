/**
 * Indian Mobile Number Validation & Formatting Utility
 *
 * Accepts valid 10-digit Indian mobile numbers starting with 6, 7, 8, or 9,
 * optionally prefixed with +91, 91 (12 digits total), or leading trunk 0 (11 digits total),
 * and allows spaces, hyphens, or parentheses as visual separators.
 */

export interface PhoneValidationResult {
  valid: boolean;
  /** Normalized E.164-friendly display format, e.g. "+91 9876543210" */
  normalized: string;
  /** Exact 10-digit national mobile number, e.g. "9876543210" */
  digits: string;
  /** Error message when valid === false */
  error?: string;
}

const ALLOWED_CHARS_REGEX = /^[0-9+\s\-()]+$/;
const INDIAN_MOBILE_10_REGEX = /^[6-9]\d{9}$/;
const REPEATED_DIGITS_REGEX = /^(\d)\1{9}$/;

export function validateIndianMobile(rawInput: string): PhoneValidationResult {
  const raw = (rawInput || '').trim();

  if (!raw) {
    return {
      valid: false,
      normalized: '',
      digits: '',
      error: 'Please enter your 10-digit Indian mobile number.',
    };
  }

  if (!ALLOWED_CHARS_REGEX.test(raw)) {
    return {
      valid: false,
      normalized: '',
      digits: '',
      error: 'Mobile number can only contain digits, spaces, hyphens, or +91.',
    };
  }

  const plusCount = (raw.match(/\+/g) || []).length;
  if (plusCount > 1 || (plusCount === 1 && !raw.startsWith('+'))) {
    return {
      valid: false,
      normalized: '',
      digits: '',
      error: 'Invalid country code format. Use +91 followed by 10 digits.',
    };
  }

  const compact = raw.replace(/[\s\-()]/g, '');
  let digits = '';

  if (compact.startsWith('+')) {
    if (!compact.startsWith('+91')) {
      return {
        valid: false,
        normalized: '',
        digits: '',
        error: 'Only Indian mobile numbers (+91) are supported.',
      };
    }
    digits = compact.slice(3);
    if (digits.length !== 10) {
      return {
        valid: false,
        normalized: '',
        digits: '',
        error: 'Enter exactly 10 digits after +91.',
      };
    }
  } else if (compact.length === 12 && compact.startsWith('91')) {
    digits = compact.slice(2);
  } else if (compact.length === 11 && compact.startsWith('0')) {
    digits = compact.slice(1);
  } else if (compact.length === 10) {
    digits = compact;
  } else if (compact.length < 10) {
    return {
      valid: false,
      normalized: '',
      digits: '',
      error: 'Indian mobile number must be 10 digits (too short).',
    };
  } else {
    return {
      valid: false,
      normalized: '',
      digits: '',
      error: 'Indian mobile number must be 10 digits (too long).',
    };
  }

  if (!INDIAN_MOBILE_10_REGEX.test(digits)) {
    return {
      valid: false,
      normalized: '',
      digits: '',
      error: 'Indian mobile numbers must start with 6, 7, 8, or 9.',
    };
  }

  if (REPEATED_DIGITS_REGEX.test(digits)) {
    return {
      valid: false,
      normalized: '',
      digits: '',
      error: 'Please enter a valid mobile number (repeated digits are not allowed).',
    };
  }

  return {
    valid: true,
    normalized: `+91 ${digits}`,
    digits,
  };
}

/**
 * Formats a stored phone number into a WhatsApp wa.me-compatible digit string.
 * Prepends India's country code (91) when a 10-digit local number is stored.
 */
export function toWhatsAppDigits(rawPhone: string): string {
  const digitsOnly = (rawPhone || '').replace(/\D/g, '');
  if (!digitsOnly) return '';
  if (digitsOnly.length === 10 && /^[6-9]/.test(digitsOnly)) {
    return `91${digitsOnly}`;
  }
  if (digitsOnly.length === 11 && digitsOnly.startsWith('0') && /^[6-9]/.test(digitsOnly.slice(1))) {
    return `91${digitsOnly.slice(1)}`;
  }
  return digitsOnly;
}
