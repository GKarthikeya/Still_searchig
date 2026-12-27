
export enum Category {
  COMPONENT = 'Component',
  PROJECT = 'Ready-made Project',
  TOOL = 'Tool'
}

export interface Product {
  id: string;
  name: string;
  description: string;
  price: number;
  codFee?: number;   // Extra charge for Cash on Delivery
  onlineFee?: number; // Extra charge (or discount if negative) for Online Payment
  category: Category;
  images: string[];
  stock: number;
  specs: string[];
}

export interface CartItem extends Product {
  quantity: number;
}

export interface OrderItem {
  id: string;
  name: string;
  price: number;
  quantity: number;
  images: string[];
}

export interface Address {
  fullName: string;
  hostelBlock: string;   // Street Address / Area (kept key for backwards compatibility)
  roomNumber: string;    // House / Flat / Door No. (kept key for backwards compatibility)
  phone: string;
  landmark?: string;
  city?: string;
  pincode?: string;
  latitude?: number;
  longitude?: number;
  locationText?: string;
}

export interface User {
  id: string;
  uid?: string;
  name: string;
  email: string;
  emailVerified?: boolean;
  role: 'user' | 'admin';
  phone?: string;
  hostelBlock?: string;
  address?: Address;
  wishlist?: string[];
}

export interface AdminRecord {
  uid: string;
  email: string;
  label?: string;
}

export type OrderStatus = 'Pending' | 'Processing' | 'Shipped' | 'Delivered' | 'Cancelled';
export type PaymentStatus =
  | 'AWAITING_PAYMENT'
  | 'PENDING_VERIFICATION'
  | 'VERIFIED'
  | 'REJECTED'
  | 'COD_PENDING';
export type CancelledBy = 'user' | 'admin';

export interface Order {
  id: string;
  userId: string;
  userName: string;
  items: OrderItem[];
  totalAmount: number;
  paymentMethod: 'COD' | 'ONLINE';
  paymentStatus?: PaymentStatus;
  utrNumber?: string;
  paymentSubmittedAt?: string;
  paymentVerifiedAt?: string;
  status: OrderStatus;
  date: string;
  deliveryAddress: Address;
  contactNumber: string;
  expectedDeliveryDate?: string;
  cancellationReason?: string;
  cancelledBy?: CancelledBy;
  cancelledAt?: string;
}

export interface SiteSettings {
  adminPhone: string;
  contactEmail?: string;
}

export type ProjectRequestStatus = 'New' | 'Reviewed' | 'Contacted' | 'Completed' | 'Archived' | 'Cancelled';

export interface CustomProjectRequest {
  id: string;
  userId?: string;
  name: string;
  email: string;
  phone: string;
  title: string;
  description: string;
  timeline?: string;
  budget?: string;
  status: ProjectRequestStatus;
  date: string;
  cancellationReason?: string;
  cancelledBy?: CancelledBy;
  cancelledAt?: string;
}

export interface Ad {
  id: string;
  title: string;
  quote: string;
  description: string;
  cta: string;
  link: string; // URL path or filter action identifier
  type: 'image' | 'video' | 'gradient';
  source: string; // URL or tailwind gradient classes
  icon: string;
}

export type SeasonalPreset =
  | 'none'
  | 'frost_santa'
  | 'diwali_diya'
  | 'new_year'
  | 'circuit_frost'
  | 'spring_sakura';

export type OrbitDirection = 'ccw' | 'cw';

export interface ButtonTheme {
  id: string;
  label: string;
  buttonText?: string;
  preset: SeasonalPreset;
  enabled: boolean;
  animationEnabled: boolean;
  orbitDirection: OrbitDirection;
  orbitSpeedSec: number;
}

export interface ReviewPhoto {
  id: string;
  reviewId: string;
  productId: string;
  userId: string;
  dataUrl: string;
  order: number;
}

export interface Review {
  id: string;
  productId: string;
  orderId: string;
  userId: string;
  userName: string;
  rating: number; // 1 to 5
  title: string;
  comment: string;
  photoCount: number;
  verifiedPurchase: boolean;
  date: string;
  photos?: ReviewPhoto[];
}

export interface ProductRatingSummary {
  average: number;
  count: number;
}

export const ADMIN_PHONE_NUMBER = "919876543210"; // Default fallback
export const PRIMARY_ADMIN_EMAIL = "gantalakarthikeya@gmail.com";
export const OWNER_CONTACT_EMAIL = "stillsearching.in.db@gmail.com";
export const OWNER_ADMIN_EMAILS = [PRIMARY_ADMIN_EMAIL, OWNER_CONTACT_EMAIL];
export const STORE_UPI_ID = "9010115720-3@ibl";
export const STORE_UPI_PAYEE_NAME = "Gantala Karthikeya";
