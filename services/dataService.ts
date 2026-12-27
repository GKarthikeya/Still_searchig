import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  limit,
  serverTimestamp,
  writeBatch,
  onSnapshot,
  deleteField,
} from 'firebase/firestore';
import {
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  updateProfile,
  signOut,
  type User as FirebaseUser,
} from 'firebase/auth';
import { db, auth, googleProvider, handleFirestoreError, OperationType } from '../firebase';
import {
  Product,
  Order,
  OrderItem,
  Category,
  User,
  AdminRecord,
  OrderStatus,
  PaymentStatus,
  CancelledBy,
  SiteSettings,
  CustomProjectRequest,
  ProjectRequestStatus,
  Ad,
  Review,
  ReviewPhoto,
  ProductRatingSummary,
  ButtonTheme,
  SeasonalPreset,
  OrbitDirection,
  ADMIN_PHONE_NUMBER,
  OWNER_CONTACT_EMAIL,
  OWNER_ADMIN_EMAILS,
  Address,
} from '../types';
import { validateIndianMobile } from '../utils/phoneValidation';
import { MAX_REVIEW_PHOTOS, isValidReviewPhotoUrl } from '../utils/imageCompression';

// --- Validation & Sanitization Helpers (synchronized with firebase-blueprint.json) ---
const ID_REGEX = /^[a-zA-Z0-9_\-]+$/;

function clampStr(value: unknown, max: number, fallback = ''): string {
  const str = typeof value === 'string' ? value.trim() : fallback;
  return str.slice(0, max);
}

function makeDocId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function ensureValidId(id: string | undefined, prefix: string): string {
  const cleaned = (id || '').trim();
  if (cleaned && cleaned.length <= 128 && ID_REGEX.test(cleaned)) {
    return cleaned;
  }
  return makeDocId(prefix);
}

function clampNum(value: unknown, min: number, max: number, fallback = 0): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function sanitizeAddress(addr: Address): Address {
  const clean: Address = {
    fullName: clampStr(addr.fullName, 120, 'Customer'),
    hostelBlock: clampStr(addr.hostelBlock, 160, 'Not provided'),
    roomNumber: clampStr(addr.roomNumber, 80, 'N/A'),
    phone: clampStr(addr.phone, 30, '0000000000'),
  };
  const landmark = clampStr(addr.landmark, 120);
  if (landmark) clean.landmark = landmark;
  const city = clampStr(addr.city, 80);
  if (city) clean.city = city;
  const pincode = clampStr(addr.pincode, 12);
  if (pincode) clean.pincode = pincode;
  if (
    typeof addr.latitude === 'number' &&
    Number.isFinite(addr.latitude) &&
    addr.latitude >= -90 &&
    addr.latitude <= 90 &&
    typeof addr.longitude === 'number' &&
    Number.isFinite(addr.longitude) &&
    addr.longitude >= -180 &&
    addr.longitude <= 180
  ) {
    clean.latitude = Number(addr.latitude.toFixed(6));
    clean.longitude = Number(addr.longitude.toFixed(6));
  }
  const locationText = clampStr(addr.locationText, 240);
  if (locationText) clean.locationText = locationText;
  return clean;
}

const PENDING_PHONE_PREFIX = 'ss_pending_phone_';

function savePendingPhone(uid: string, phone: string): void {
  try {
    sessionStorage.setItem(`${PENDING_PHONE_PREFIX}${uid}`, clampStr(phone, 30));
  } catch {
    // Ignore storage unavailability
  }
}

function getPendingPhone(uid: string): string | undefined {
  try {
    const val = sessionStorage.getItem(`${PENDING_PHONE_PREFIX}${uid}`);
    return val ? clampStr(val, 30) : undefined;
  } catch {
    return undefined;
  }
}

function clearPendingPhone(uid: string): void {
  try {
    sessionStorage.removeItem(`${PENDING_PHONE_PREFIX}${uid}`);
  } catch {
    // Ignore storage unavailability
  }
}

const VALID_PROJECT_STATUSES: ProjectRequestStatus[] = [
  'New',
  'Reviewed',
  'Contacted',
  'Completed',
  'Archived',
  'Cancelled',
];

const VALID_ORDER_STATUSES: OrderStatus[] = [
  'Pending',
  'Processing',
  'Shipped',
  'Delivered',
  'Cancelled',
];

function mapCustomProjectDoc(id: string, data: Record<string, unknown>): CustomProjectRequest {
  const rawStatus = data.status as ProjectRequestStatus;
  return {
    id,
    userId: typeof data.userId === 'string' ? data.userId : undefined,
    name: clampStr(data.name, 120),
    email: clampStr(data.email, 200),
    phone: clampStr(data.phone, 30),
    title: clampStr(data.title, 160),
    description: clampStr(data.description, 2500),
    timeline: typeof data.timeline === 'string' ? data.timeline : undefined,
    budget: typeof data.budget === 'string' ? data.budget : undefined,
    status: VALID_PROJECT_STATUSES.includes(rawStatus) ? rawStatus : 'New',
    date: clampStr(data.date, 40),
    cancellationReason:
      typeof data.cancellationReason === 'string' ? clampStr(data.cancellationReason, 500) : undefined,
    cancelledBy:
      data.cancelledBy === 'user' || data.cancelledBy === 'admin' ? data.cancelledBy : undefined,
    cancelledAt: typeof data.cancelledAt === 'string' ? clampStr(data.cancelledAt, 40) : undefined,
  };
}

const VALID_PAYMENT_STATUSES: PaymentStatus[] = [
  'AWAITING_PAYMENT',
  'PENDING_VERIFICATION',
  'VERIFIED',
  'REJECTED',
  'COD_PENDING',
];

function mapOrderDoc(id: string, data: Record<string, unknown>): Order {
  const rawStatus = data.status as OrderStatus;
  const paymentMethod = data.paymentMethod === 'ONLINE' ? 'ONLINE' : 'COD';
  const rawPaymentStatus = data.paymentStatus as PaymentStatus;
  const status = VALID_ORDER_STATUSES.includes(rawStatus) ? rawStatus : 'Pending';
  const paymentStatus: PaymentStatus = VALID_PAYMENT_STATUSES.includes(rawPaymentStatus)
    ? rawPaymentStatus
    : paymentMethod === 'COD'
      ? 'COD_PENDING'
      : status === 'Delivered'
        ? 'VERIFIED'
        : 'PENDING_VERIFICATION';
  return {
    id,
    userId: clampStr(data.userId, 128),
    userName: clampStr(data.userName, 120),
    items: Array.isArray(data.items)
      ? (data.items as OrderItem[]).map((item) => ({
          ...item,
          images: resolveProductImages(item.id || '', item.name || '', item.images),
        }))
      : [],
    totalAmount: clampNum(data.totalAmount, 0, 10000000),
    paymentMethod,
    paymentStatus,
    utrNumber: typeof data.utrNumber === 'string' ? clampStr(data.utrNumber, 64) : undefined,
    paymentSubmittedAt:
      typeof data.paymentSubmittedAt === 'string' ? clampStr(data.paymentSubmittedAt, 40) : undefined,
    paymentVerifiedAt:
      typeof data.paymentVerifiedAt === 'string' ? clampStr(data.paymentVerifiedAt, 40) : undefined,
    status,
    date: clampStr(data.date, 40),
    deliveryAddress: data.deliveryAddress as Address,
    contactNumber: clampStr(data.contactNumber, 30),
    expectedDeliveryDate:
      typeof data.expectedDeliveryDate === 'string' ? data.expectedDeliveryDate : undefined,
    cancellationReason:
      typeof data.cancellationReason === 'string' ? clampStr(data.cancellationReason, 500) : undefined,
    cancelledBy:
      data.cancelledBy === 'user' || data.cancelledBy === 'admin' ? data.cancelledBy : undefined,
    cancelledAt: typeof data.cancelledAt === 'string' ? clampStr(data.cancelledAt, 40) : undefined,
  };
}

function normalizeCancellationReason(reason: string): string {
  const clean = clampStr(reason, 500);
  if (clean.length < 3) {
    throw new Error('Please provide a reason for cancellation (at least 3 characters).');
  }
  return clean;
}

export function makeReviewId(productId: string, userId: string): string {
  const cleanP = (productId || '').replace(/[^a-zA-Z0-9_\-]/g, '').slice(0, 60) || 'prod';
  const cleanU = (userId || '').replace(/[^a-zA-Z0-9_\-]/g, '').slice(0, 48) || 'user';
  return `rev-${cleanP}-${cleanU}`;
}

function mapReviewDoc(id: string, data: Record<string, unknown>): Review {
  const rawRating = Math.round(clampNum(data.rating, 1, 5, 5));
  return {
    id,
    productId: clampStr(data.productId, 128),
    orderId: clampStr(data.orderId, 128),
    userId: clampStr(data.userId, 128),
    userName: clampStr(data.userName, 120, 'Verified Buyer'),
    rating: rawRating,
    title: clampStr(data.title, 140),
    comment: clampStr(data.comment, 2000),
    photoCount: Math.max(0, Math.min(MAX_REVIEW_PHOTOS, Math.floor(clampNum(data.photoCount, 0, MAX_REVIEW_PHOTOS, 0)))),
    verifiedPurchase: data.verifiedPurchase === true,
    date: clampStr(data.date, 40),
    photos: [],
  };
}

const DEFAULT_PRODUCT_IMAGE = '/images/electronics_default.jpg';

function isPlaceholderImageUrl(url: string): boolean {
  return !url || url.includes('picsum.photos');
}

const DEDICATED_CATALOG_IMAGES: Record<string, string> = {
  'arduino-uno-r3': '/images/arduino_uno_r3.jpg',
  'smart-dustbin-project': '/images/smart_dustbin_project.jpg',
  'jumper-wires-mm': '/images/jumper_wires_mm.jpg',
  'ultrasonic-hc-sr04': '/images/ultrasonic_hc_sr04.jpg',
  'servo-sg90': '/images/servo_sg90.jpg',
  'nodemcu-esp8266': '/images/nodemcu_esp8266.jpg',
  'relay-module-4ch': '/images/relay_module_4ch.jpg',
  'l298n-motor-driver': '/images/l298n_motor_driver.jpg',
  'oled-ssd1306': '/images/oled_ssd1306.jpg',
  'line-follower-robot': '/images/line_follower_robot.jpg',
  'smart-plant-watering': '/images/smart_plant_watering.jpg',
  'home-automation-esp32': '/images/iot_home_automation.jpg',
  'rfid-door-lock': '/images/rfid_door_lock.jpg',
  'digital-multimeter': '/images/digital_multimeter.jpg',
  'soldering-iron-kit': '/images/soldering_iron_kit.jpg',
};

function getDefaultImageForProduct(productId: string, name: string): string {
  if (DEDICATED_CATALOG_IMAGES[productId]) return DEDICATED_CATALOG_IMAGES[productId];
  const key = `${productId} ${name}`.toLowerCase();
  if (key.includes('arduino') || key.includes('uno')) return '/images/arduino_uno_r3.jpg';
  if (key.includes('dustbin') || key.includes('trash')) return '/images/smart_dustbin_project.jpg';
  if (key.includes('jumper') || key.includes('wire')) return '/images/jumper_wires_mm.jpg';
  if (key.includes('esp8266') || key.includes('nodemcu')) return '/images/nodemcu_esp8266.jpg';
  if (key.includes('esp32') || key.includes('esp 32') || key.includes('esp-32')) return '/images/esp32_devkit.jpg';
  if (key.includes('ultrasonic') || key.includes('hc-sr04')) return '/images/ultrasonic_hc_sr04.jpg';
  if (key.includes('servo') || key.includes('sg90')) return '/images/servo_sg90.jpg';
  if (key.includes('l298n') || key.includes('motor driver')) return '/images/l298n_motor_driver.jpg';
  if (key.includes('oled') || key.includes('ssd1306')) return '/images/oled_ssd1306.jpg';
  if (key.includes('rfid') || key.includes('door lock')) return '/images/rfid_door_lock.jpg';
  if (key.includes('soldering') || key.includes('solder')) return '/images/soldering_iron_kit.jpg';
  if (key.includes('relay')) return '/images/relay_module_4ch.jpg';
  if (key.includes('line follower') || key.includes('obstacle') || key.includes('robot')) return '/images/line_follower_robot.jpg';
  if (key.includes('plant') || key.includes('irrigation') || key.includes('moisture')) return '/images/smart_plant_watering.jpg';
  if (key.includes('home automation') || key.includes('iot smart home')) return '/images/iot_home_automation.jpg';
  if (key.includes('multimeter')) return '/images/digital_multimeter.jpg';
  return DEFAULT_PRODUCT_IMAGE;
}

function resolveProductImages(productId: string, name: string, rawImages: unknown): string[] {
  const list = Array.isArray(rawImages)
    ? rawImages.map((u) => clampStr(u, 2000)).filter((u) => u.length > 0)
    : [];
  const custom = list.filter((u) => !isPlaceholderImageUrl(u));
  if (custom.length > 0) {
    const dedicated = DEDICATED_CATALOG_IMAGES[productId];
    // Automatically upgrade previously seeded shared local /images/ paths to each product's exact photo
    if (dedicated && custom.length === 1 && custom[0].startsWith('/images/') && custom[0] !== dedicated) {
      return [dedicated];
    }
    return custom.slice(0, 10);
  }
  return [getDefaultImageForProduct(productId, name)];
}

function sanitizeImages(images: string[]): string[] {
  const valid = (Array.isArray(images) ? images : [])
    .map((u) => clampStr(u, 2000))
    .filter(
      (u) =>
        u.length > 0 &&
        !isPlaceholderImageUrl(u) &&
        (u.startsWith('https://') || u.startsWith('http://') || u.startsWith('/images/'))
    )
    .slice(0, 10);
  return valid.length > 0 ? valid : [DEFAULT_PRODUCT_IMAGE];
}

function sanitizeSpecs(specs: string[]): string[] {
  return (Array.isArray(specs) ? specs : [])
    .map((s) => clampStr(s, 200))
    .filter(Boolean)
    .slice(0, 20);
}

// --- Starter Catalog Seed Data (triggered only by explicit admin button click) ---
const STARTER_PRODUCTS: Product[] = [
  {
    id: 'arduino-uno-r3',
    name: 'Arduino Uno R3',
    description: 'The standard microcontroller board for beginner electronics projects.',
    price: 450,
    codFee: 20,
    onlineFee: 0,
    category: Category.COMPONENT,
    images: ['/images/arduino_uno_r3.jpg'],
    stock: 50,
    specs: ['ATmega328P', '5V Operating Voltage', '14 Digital I/O Pins'],
  },
  {
    id: 'smart-dustbin-project',
    name: 'Smart Dustbin Project',
    description: 'Complete ready-made project with ultrasonic sensors and servo motor.',
    price: 1200,
    codFee: 50,
    onlineFee: 10,
    category: Category.PROJECT,
    images: ['/images/smart_dustbin_project.jpg'],
    stock: 5,
    specs: ['Includes Code', 'Fully Assembled', 'Battery Included'],
  },
  {
    id: 'jumper-wires-mm',
    name: 'Jumper Wires (Male-Male)',
    description: 'Pack of 65 jumper wires for breadboarding and prototyping.',
    price: 120,
    codFee: 10,
    onlineFee: 0,
    category: Category.COMPONENT,
    images: ['/images/jumper_wires_mm.jpg'],
    stock: 100,
    specs: ['Various Lengths', 'Multi-color'],
  },
];

const EXPANDED_CATALOG_PRODUCTS: Product[] = [
  ...STARTER_PRODUCTS,
  // --- Components ---
  {
    id: 'ultrasonic-hc-sr04',
    name: 'HC-SR04 Ultrasonic Sensor',
    description: 'Non-contact distance measuring sensor (2 cm to 400 cm) ideal for robotics and smart automation.',
    price: 85,
    codFee: 10,
    onlineFee: 0,
    category: Category.COMPONENT,
    images: ['/images/ultrasonic_hc_sr04.jpg'],
    stock: 60,
    specs: ['5V Operating Voltage', '2cm – 400cm Range', '4-Pin Interface (VCC/Trig/Echo/GND)'],
  },
  {
    id: 'servo-sg90',
    name: 'SG90 Micro Servo Motor',
    description: 'Lightweight 9g micro servo motor with 180° rotation and mounting horns for student builds.',
    price: 110,
    codFee: 10,
    onlineFee: 0,
    category: Category.COMPONENT,
    images: ['/images/servo_sg90.jpg'],
    stock: 45,
    specs: ['4.8V – 6V Operating Voltage', '180° Rotation', 'Includes 3 Servo Horns'],
  },
  {
    id: 'nodemcu-esp8266',
    name: 'NodeMCU ESP8266 Wi-Fi Board',
    description: 'Popular low-cost IoT development board with built-in Wi-Fi and Arduino IDE compatibility.',
    price: 320,
    codFee: 15,
    onlineFee: 0,
    category: Category.COMPONENT,
    images: ['/images/nodemcu_esp8266.jpg'],
    stock: 35,
    specs: ['ESP-12E Wi-Fi Module', 'Micro-USB Interface', '3.3V Logic Level'],
  },
  {
    id: 'relay-module-4ch',
    name: '4-Channel 5V Relay Module',
    description: 'Optocoupler-isolated 4-channel relay board for switching lights, fans, and AC/DC appliances safely.',
    price: 185,
    codFee: 15,
    onlineFee: 0,
    category: Category.COMPONENT,
    images: ['/images/relay_module_4ch.jpg'],
    stock: 30,
    specs: ['5V Control Signal', '10A 250V AC Rating', 'Active Low Trigger with LEDs'],
  },
  {
    id: 'l298n-motor-driver',
    name: 'L298N Dual H-Bridge Motor Driver',
    description: 'High-power dual DC or stepper motor driver board for line followers and robot cars.',
    price: 165,
    codFee: 15,
    onlineFee: 0,
    category: Category.COMPONENT,
    images: ['/images/l298n_motor_driver.jpg'],
    stock: 40,
    specs: ['5V – 35V Drive Voltage', '2A per Channel', 'Built-in 5V Regulator'],
  },
  {
    id: 'oled-ssd1306',
    name: '0.96" I2C OLED Display (SSD1306)',
    description: 'Crisp monochrome 128×64 OLED screen using only two I2C wires for Arduino and ESP32 projects.',
    price: 220,
    codFee: 15,
    onlineFee: 0,
    category: Category.COMPONENT,
    images: ['/images/oled_ssd1306.jpg'],
    stock: 30,
    specs: ['128×64 Resolution', 'I2C Interface', '3.3V – 5V Compatible'],
  },
  {
    id: 'dht11-sensor-module',
    name: 'DHT11 Temperature & Humidity Sensor',
    description: 'Calibrated digital temperature and humidity sensor module ready for weather and IoT builds.',
    price: 95,
    codFee: 10,
    onlineFee: 0,
    category: Category.COMPONENT,
    images: ['/images/electronics_default.jpg'],
    stock: 70,
    specs: ['0–50°C Temp Range', '20–90% RH Humidity', '3-Pin Breakout PCB'],
  },
  {
    id: 'pir-motion-hc-sr501',
    name: 'HC-SR501 PIR Motion Sensor',
    description: 'Passive infrared human motion detector with adjustable sensitivity and delay potentiometers.',
    price: 90,
    codFee: 10,
    onlineFee: 0,
    category: Category.COMPONENT,
    images: ['/images/electronics_default.jpg'],
    stock: 55,
    specs: ['Up to 7m Detection Range', '5V – 20V Input', 'Adjustable Hold Time'],
  },
  {
    id: 'breadboard-830',
    name: '830-Point Solderless Breadboard',
    description: 'Full-size prototyping breadboard with power rails for clean, reusable circuit layouts.',
    price: 140,
    codFee: 10,
    onlineFee: 0,
    category: Category.COMPONENT,
    images: ['/images/electronics_default.jpg'],
    stock: 65,
    specs: ['830 Tie Points', 'Dual Power Rails', 'Self-Adhesive Backing'],
  },
  // --- Ready-Made Projects ---
  {
    id: 'line-follower-robot',
    name: 'Autonomous Line Follower Robot',
    description: 'Fully assembled 2WD robot car with Arduino Uno, L298N driver, and IR sensor array. Source code and wiring diagram included.',
    price: 1650,
    codFee: 60,
    onlineFee: 0,
    category: Category.PROJECT,
    images: ['/images/line_follower_robot.jpg'],
    stock: 8,
    specs: ['Fully Assembled & Tested', 'Arduino Code + Report', '2WD Acrylic Chassis'],
  },
  {
    id: 'smart-plant-watering',
    name: 'Automatic Plant Watering System',
    description: 'Smart irrigation kit that monitors soil moisture and automatically activates a mini water pump when soil dries out.',
    price: 1450,
    codFee: 50,
    onlineFee: 0,
    category: Category.PROJECT,
    images: ['/images/smart_plant_watering.jpg'],
    stock: 7,
    specs: ['Soil Moisture Probe', 'Mini Submersible Pump', 'Source Code Included'],
  },
  {
    id: 'home-automation-esp32',
    name: 'IoT Smart Home Automation Kit',
    description: 'Control up to 4 appliances from your phone over Wi-Fi using an ESP32 and isolated 4-channel relay board.',
    price: 1850,
    codFee: 60,
    onlineFee: 0,
    category: Category.PROJECT,
    images: ['/images/iot_home_automation.jpg'],
    stock: 6,
    specs: ['ESP32 + 4-Ch Relay', 'Web/Mobile Dashboard Code', 'Mounted Demo Board'],
  },
  {
    id: 'obstacle-avoiding-car',
    name: 'Ultrasonic Obstacle Avoiding Car',
    description: 'Autonomous smart robot car that scans its path using an HC-SR04 sensor and servo motor to steer around obstacles.',
    price: 1750,
    codFee: 60,
    onlineFee: 0,
    category: Category.PROJECT,
    images: ['/images/line_follower_robot.jpg'],
    stock: 6,
    specs: ['HC-SR04 + SG90 Scanner', 'Fully Assembled', 'Ready for Viva Demo'],
  },
  {
    id: 'rfid-door-lock',
    name: 'RFID Smart Door Lock System',
    description: 'Keycard access control prototype featuring an RC522 RFID reader, servo latch, buzzer, and LCD status feedback.',
    price: 1550,
    codFee: 50,
    onlineFee: 0,
    category: Category.PROJECT,
    images: ['/images/rfid_door_lock.jpg'],
    stock: 5,
    specs: ['RC522 + 2 Keycards', 'Servo Lock Mechanism', 'Full Arduino Sketch'],
  },
  // --- Tools ---
  {
    id: 'digital-multimeter',
    name: 'Digital Multimeter (DT830D)',
    description: 'Compact student multimeter for checking DC/AC voltage, current, resistance, diode, and continuity.',
    price: 340,
    codFee: 20,
    onlineFee: 0,
    category: Category.TOOL,
    images: ['/images/digital_multimeter.jpg'],
    stock: 25,
    specs: ['DC/AC Voltage & Resistance', 'Continuity Buzzer', 'Includes Red/Black Probes'],
  },
  {
    id: 'soldering-iron-kit',
    name: '60W Soldering Iron Starter Kit',
    description: 'Essential PCB soldering iron with stand, solder wire roll, and sponge for electronics labs and projects.',
    price: 490,
    codFee: 25,
    onlineFee: 0,
    category: Category.TOOL,
    images: ['/images/soldering_iron_kit.jpg'],
    stock: 18,
    specs: ['60W Fast Heating', 'Metal Stand Included', 'Solder Wire & Sponge'],
  },
];

export const STARTER_ADS: Ad[] = [
  {
    id: 'ad-delivery',
    title: 'Fastest Campus Delivery',
    quote: '"Time is money. We save both."',
    description: 'Get your orders delivered to your hostel within 4-5 days.',
    cta: 'Shop Now',
    link: '/#store',
    type: 'gradient',
    source: 'from-emerald-600 to-teal-800',
    icon: '🚚',
  },
  {
    id: 'ad-components',
    title: 'Electronic Components',
    quote: '"Big things have small beginnings."',
    description: 'Sensors, wires, boards, and motors. Everything you need to build.',
    cta: 'View Components',
    link: 'filter:Component',
    type: 'gradient',
    source: 'from-blue-700 to-indigo-800',
    icon: '🔌',
  },
  {
    id: 'ad-projects',
    title: 'Ready-Made Projects',
    quote: '"Stand on the shoulders of giants."',
    description: 'Running late? Buy fully assembled projects with code included.',
    cta: 'Browse Projects',
    link: 'filter:Ready-made Project',
    type: 'gradient',
    source: 'from-orange-600 to-red-700',
    icon: '🤖',
  },
  {
    id: 'ad-ai-ideas',
    title: 'Need a New Idea?',
    quote: '"Creativity is intelligence having fun."',
    description: 'Stuck? Let our AI suggest unique project themes for you.',
    cta: 'Try AI Generator',
    link: '/ideas',
    type: 'gradient',
    source: 'from-purple-700 to-pink-600',
    icon: '🧠',
  },
];

// Deduplicate concurrent auth profile syncs (e.g., onAuthStateChanged + signInWithPopup firing together)
const pendingUserSyncs = new Map<string, Promise<User>>();

// --- Firestore Data Service ---
export const dataService = {
  // Authentication (Google Sign-In)
  signInWithGoogle: async (): Promise<User> => {
    const result = await signInWithPopup(auth, googleProvider);
    return dataService.syncAuthUser(result.user);
  },

  signInWithGoogleRedirect: async (): Promise<void> => {
    await signInWithRedirect(auth, googleProvider);
  },

  consumeRedirectResult: async (): Promise<User | null> => {
    const result = await getRedirectResult(auth);
    if (!result?.user) return null;
    return dataService.syncAuthUser(result.user);
  },

  signInWithEmail: async (email: string, password: string): Promise<User> => {
    const cleanEmail = clampStr(email, 200);
    const cred = await signInWithEmailAndPassword(auth, cleanEmail, password);
    return dataService.syncAuthUser(cred.user);
  },

  signUpWithEmail: async (name: string, email: string, password: string, phone?: string): Promise<User> => {
    const cleanName = clampStr(name, 120) || 'Student';
    const cleanEmail = clampStr(email, 200);
    let normalizedPhone: string | undefined;
    if (phone !== undefined && phone.trim()) {
      const check = validateIndianMobile(phone);
      if (!check.valid) {
        throw new Error(check.error || 'Please enter a valid 10-digit Indian mobile number.');
      }
      normalizedPhone = check.normalized;
    }
    const cred = await createUserWithEmailAndPassword(auth, cleanEmail, password);
    if (normalizedPhone) {
      savePendingPhone(cred.user.uid, normalizedPhone);
    }
    await updateProfile(cred.user, { displayName: cleanName });
    try {
      await sendEmailVerification(cred.user);
    } catch (err) {
      console.warn('Could not send verification email immediately:', err);
    }
    return dataService.syncAuthUser(cred.user);
  },

  sendPasswordReset: async (email: string): Promise<void> => {
    await sendPasswordResetEmail(auth, clampStr(email, 200));
  },

  resendVerificationEmail: async (): Promise<void> => {
    if (!auth.currentUser) {
      throw new Error('Please sign in first.');
    }
    await sendEmailVerification(auth.currentUser);
  },

  reloadCurrentUser: async (): Promise<User | null> => {
    if (!auth.currentUser) return null;
    await auth.currentUser.reload();
    await auth.currentUser.getIdToken(true);
    pendingUserSyncs.delete(auth.currentUser.uid);
    return dataService.syncAuthUser(auth.currentUser);
  },

  logout: async (): Promise<void> => {
    await signOut(auth);
  },

  syncAuthUser: (fbUser: FirebaseUser): Promise<User> => {
    const existingSync = pendingUserSyncs.get(fbUser.uid);
    if (existingSync) {
      return existingSync;
    }

    const syncPromise = (async (): Promise<User> => {
      try {
        const displayName =
          clampStr(fbUser.displayName, 120) ||
          clampStr(fbUser.email?.split('@')[0], 120) ||
          'Student';
        const email = clampStr(fbUser.email, 200);

        const pendingPhone = getPendingPhone(fbUser.uid);

        // Firestore rules require verified email before profile creation/writes.
        if (!fbUser.emailVerified) {
          return {
            id: fbUser.uid,
            uid: fbUser.uid,
            name: displayName,
            email,
            phone: pendingPhone,
            emailVerified: false,
            role: 'user',
            wishlist: [],
          };
        }

        const userPath = `users/${fbUser.uid}`;
        const userRef = doc(db, 'users', fbUser.uid);
        let userSnap;
        try {
          userSnap = await getDoc(userRef);
        } catch (error) {
          handleFirestoreError(error, OperationType.GET, userPath);
        }

        let userData: User;
        if (!userSnap.exists()) {
          try {
            const newProfile: Record<string, unknown> = {
              uid: fbUser.uid,
              name: displayName,
              email,
              role: 'user',
              wishlist: [],
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            };
            if (pendingPhone) {
              newProfile.phone = pendingPhone;
            }
            await setDoc(userRef, newProfile);
            if (pendingPhone) clearPendingPhone(fbUser.uid);
            userData = {
              id: fbUser.uid,
              uid: fbUser.uid,
              name: displayName,
              email,
              phone: pendingPhone,
              role: 'user',
              wishlist: [],
            };
          } catch (createError) {
            // If another tab/device created the profile simultaneously, re-read it instead of failing
            try {
              const retrySnap = await getDoc(userRef);
              if (retrySnap.exists()) {
                const raw = retrySnap.data();
                userData = {
                  id: fbUser.uid,
                  uid: fbUser.uid,
                  name: clampStr(raw.name, 120, 'Student'),
                  email: clampStr(raw.email, 200, fbUser.email || ''),
                  role: raw.role === 'admin' ? 'admin' : 'user',
                  phone: typeof raw.phone === 'string' ? raw.phone : undefined,
                  hostelBlock: typeof raw.hostelBlock === 'string' ? raw.hostelBlock : undefined,
                  address: raw.address as Address | undefined,
                  wishlist: Array.isArray(raw.wishlist) ? raw.wishlist : [],
                };
              } else {
                handleFirestoreError(createError, OperationType.CREATE, userPath);
              }
            } catch {
              handleFirestoreError(createError, OperationType.CREATE, userPath);
            }
          }
        } else {
          const raw = userSnap.data();
          const storedPhone = typeof raw.phone === 'string' && raw.phone ? raw.phone : undefined;
          let resolvedPhone = storedPhone;
          if (!storedPhone && pendingPhone) {
            try {
              await updateDoc(userRef, {
                phone: pendingPhone,
                updatedAt: serverTimestamp(),
              });
              resolvedPhone = pendingPhone;
              clearPendingPhone(fbUser.uid);
            } catch (err) {
              console.warn('Could not persist pending mobile number:', err);
            }
          } else if (storedPhone && pendingPhone) {
            clearPendingPhone(fbUser.uid);
          }
          userData = {
            id: fbUser.uid,
            uid: fbUser.uid,
            name: clampStr(raw.name, 120, 'Student'),
            email: clampStr(raw.email, 200, fbUser.email || ''),
            role: raw.role === 'admin' ? 'admin' : 'user',
            phone: resolvedPhone,
            hostelBlock: typeof raw.hostelBlock === 'string' ? raw.hostelBlock : undefined,
            address: raw.address as Address | undefined,
            wishlist: Array.isArray(raw.wishlist) ? raw.wishlist : [],
          };
        }

        // Check trusted admin status (verified primary/owner admin emails OR /admins/{uid})
        const isPrimaryAdmin =
          fbUser.emailVerified && OWNER_ADMIN_EMAILS.includes(fbUser.email || '');
        let isListedAdmin = false;
        if (!isPrimaryAdmin) {
          try {
            const adminSnap = await getDoc(doc(db, 'admins', fbUser.uid));
            isListedAdmin = adminSnap.exists();
          } catch (error) {
            console.warn('Admin status check failed:', error);
          }
        }

        return {
          ...userData,
          emailVerified: true,
          role: isPrimaryAdmin || isListedAdmin ? 'admin' : 'user',
        };
      } finally {
        pendingUserSyncs.delete(fbUser.uid);
      }
    })();

    pendingUserSyncs.set(fbUser.uid, syncPromise);
    return syncPromise;
  },

  // Users Management (Admin)
  getAllUsers: async (): Promise<User[]> => {
    const path = 'users';
    try {
      const q = query(collection(db, path), limit(100));
      const snap = await getDocs(q);
      return snap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          uid: data.uid || d.id,
          name: clampStr(data.name, 120, 'Student'),
          email: clampStr(data.email, 200),
          role: data.role === 'admin' ? 'admin' : 'user',
          phone: typeof data.phone === 'string' ? data.phone : undefined,
          hostelBlock: typeof data.hostelBlock === 'string' ? data.hostelBlock : undefined,
          address: data.address as Address | undefined,
          wishlist: Array.isArray(data.wishlist) ? data.wishlist : [],
        };
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  },

  // Admins Allowlist Management (Admin)
  getAdmins: async (): Promise<AdminRecord[]> => {
    const path = 'admins';
    try {
      const q = query(collection(db, path), limit(50));
      const snap = await getDocs(q);
      return snap.docs.map((d) => {
        const data = d.data();
        return {
          uid: d.id,
          email: clampStr(data.email, 200),
          label: typeof data.label === 'string' ? data.label : undefined,
        };
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  },

  addAdmin: async (uid: string, email: string, label?: string): Promise<void> => {
    const safeUid = clampStr(uid, 128);
    if (!safeUid || !ID_REGEX.test(safeUid)) {
      throw new Error('Please enter a valid Firebase User ID.');
    }
    const path = `admins/${safeUid}`;
    try {
      const payload: Record<string, unknown> = {
        uid: safeUid,
        email: clampStr(email, 200),
        createdAt: serverTimestamp(),
      };
      const cleanLabel = clampStr(label, 100);
      if (cleanLabel) payload.label = cleanLabel;
      await setDoc(doc(db, 'admins', safeUid), payload);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  },

  removeAdmin: async (uid: string): Promise<void> => {
    const safeUid = clampStr(uid, 128);
    const path = `admins/${safeUid}`;
    try {
      await deleteDoc(doc(db, 'admins', safeUid));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  },

  // Settings
  getSettings: async (): Promise<SiteSettings> => {
    const path = 'settings/store';
    try {
      const snap = await getDoc(doc(db, 'settings', 'store'));
      if (snap.exists()) {
        const data = snap.data();
        return {
          adminPhone: clampStr(data.adminPhone, 30) || ADMIN_PHONE_NUMBER,
          contactEmail: clampStr(data.contactEmail, 200) || OWNER_CONTACT_EMAIL,
        };
      }
      return { adminPhone: ADMIN_PHONE_NUMBER, contactEmail: OWNER_CONTACT_EMAIL };
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, path);
    }
  },

  saveSettings: async (settings: SiteSettings): Promise<void> => {
    const path = 'settings/store';
    try {
      const ref = doc(db, 'settings', 'store');
      const snap = await getDoc(ref);
      const payload: Record<string, unknown> = {
        adminPhone: clampStr(settings.adminPhone, 30),
        updatedAt: serverTimestamp(),
      };
      const cleanEmail = clampStr(settings.contactEmail, 200);
      if (cleanEmail) {
        payload.contactEmail = cleanEmail;
      }
      if (snap.exists()) {
        await updateDoc(ref, payload);
      } else {
        await setDoc(ref, payload);
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  },

  // Custom College Project Inquiries
  submitCustomProject: async (
    input: Omit<CustomProjectRequest, 'id' | 'status' | 'date'>
  ): Promise<CustomProjectRequest> => {
    const id = makeDocId('cpr');
    const path = `customProjects/${id}`;
    const cleanName = clampStr(input.name, 120);
    const cleanEmail = clampStr(input.email, 200);
    const cleanPhone = clampStr(input.phone, 30);
    const cleanTitle = clampStr(input.title, 160);
    const cleanDescription = clampStr(input.description, 2500);
    const cleanTimeline = clampStr(input.timeline, 60);
    const cleanBudget = clampStr(input.budget, 60);

    if (!cleanName || !cleanEmail || !cleanPhone || !cleanTitle || !cleanDescription) {
      throw new Error('Please complete all required project fields.');
    }

    const nowIso = new Date().toISOString();
    const record: Record<string, unknown> = {
      id,
      name: cleanName,
      email: cleanEmail,
      phone: cleanPhone,
      title: cleanTitle,
      description: cleanDescription,
      status: 'New' as ProjectRequestStatus,
      date: nowIso,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    if (auth.currentUser?.uid && ID_REGEX.test(auth.currentUser.uid)) {
      record.userId = auth.currentUser.uid;
    }
    if (cleanTimeline) record.timeline = cleanTimeline;
    if (cleanBudget) record.budget = cleanBudget;

    try {
      await setDoc(doc(db, 'customProjects', id), record);
      return {
        id,
        userId: typeof record.userId === 'string' ? record.userId : undefined,
        name: cleanName,
        email: cleanEmail,
        phone: cleanPhone,
        title: cleanTitle,
        description: cleanDescription,
        timeline: cleanTimeline || undefined,
        budget: cleanBudget || undefined,
        status: 'New',
        date: nowIso,
      };
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  },

  getCustomProjects: async (isAdminUser = true, userId?: string): Promise<CustomProjectRequest[]> => {
    const path = 'customProjects';
    try {
      const q = isAdminUser
        ? query(collection(db, path), limit(100))
        : query(collection(db, path), where('userId', '==', userId || ''), limit(50));
      const snap = await getDocs(q);
      const list = snap.docs.map((d) => mapCustomProjectDoc(d.id, d.data() as Record<string, unknown>));
      return list.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  },

  subscribeCustomProjects: (
    isAdminUser: boolean,
    userId: string,
    onData: (list: CustomProjectRequest[]) => void,
    onError?: (err: unknown) => void
  ): (() => void) => {
    const path = 'customProjects';
    const q = isAdminUser
      ? query(collection(db, path), limit(100))
      : query(collection(db, path), where('userId', '==', userId), limit(50));
    return onSnapshot(
      q,
      (snap) => {
        const list = snap.docs
          .map((d) => mapCustomProjectDoc(d.id, d.data() as Record<string, unknown>))
          .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
        onData(list);
      },
      (error) => {
        if (onError) {
          onError(error);
        } else {
          console.error('Custom projects listener error:', error);
        }
      }
    );
  },

  updateCustomProjectStatus: async (
    requestId: string,
    status: ProjectRequestStatus,
    cancellationReason?: string,
    cancelledBy: CancelledBy = 'admin'
  ): Promise<void> => {
    const path = `customProjects/${requestId}`;
    try {
      const payload: Record<string, unknown> = {
        status,
        updatedAt: serverTimestamp(),
      };
      if (status === 'Cancelled') {
        payload.cancellationReason = normalizeCancellationReason(
          cancellationReason || 'Cancelled by administrator.'
        );
        payload.cancelledBy = cancelledBy;
        payload.cancelledAt = new Date().toISOString();
      } else {
        payload.cancellationReason = deleteField();
        payload.cancelledBy = deleteField();
        payload.cancelledAt = deleteField();
      }
      await updateDoc(doc(db, 'customProjects', requestId), payload);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  },

  cancelCustomProject: async (
    requestId: string,
    reason: string,
    cancelledBy: CancelledBy = 'user'
  ): Promise<void> => {
    const path = `customProjects/${requestId}`;
    const cleanReason = normalizeCancellationReason(reason);
    try {
      await updateDoc(doc(db, 'customProjects', requestId), {
        status: 'Cancelled',
        cancellationReason: cleanReason,
        cancelledBy,
        cancelledAt: new Date().toISOString(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  },

  deleteCustomProject: async (requestId: string): Promise<void> => {
    const path = `customProjects/${requestId}`;
    try {
      await deleteDoc(doc(db, 'customProjects', requestId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  },

  // Ads
  getAds: async (): Promise<Ad[]> => {
    const path = 'ads';
    try {
      const q = query(collection(db, path), limit(50));
      const snap = await getDocs(q);
      return snap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          title: clampStr(data.title, 120),
          quote: clampStr(data.quote, 200),
          description: clampStr(data.description, 500),
          cta: clampStr(data.cta, 60, 'Learn More'),
          link: clampStr(data.link, 500, '/'),
          type: (data.type === 'image' || data.type === 'video' ? data.type : 'gradient') as Ad['type'],
          source: clampStr(data.source, 2000),
          icon: clampStr(data.icon, 16, '✨'),
        };
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  },

  saveAd: async (ad: Ad, isEdit: boolean): Promise<Ad> => {
    const id = ensureValidId(ad.id, 'ad');
    const path = `ads/${id}`;
    const base = {
      title: clampStr(ad.title, 120, 'Featured'),
      quote: clampStr(ad.quote, 200),
      description: clampStr(ad.description, 500),
      cta: clampStr(ad.cta, 60, 'Shop Now'),
      link: clampStr(ad.link, 500, '/'),
      type: (ad.type === 'image' || ad.type === 'video' ? ad.type : 'gradient') as Ad['type'],
      source: clampStr(ad.source, 2000),
      icon: clampStr(ad.icon, 16, '✨'),
    };
    try {
      const ref = doc(db, 'ads', id);
      if (isEdit) {
        await updateDoc(ref, { ...base, updatedAt: serverTimestamp() });
      } else {
        await setDoc(ref, {
          id,
          ...base,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      return { id, ...base };
    } catch (error) {
      handleFirestoreError(error, isEdit ? OperationType.UPDATE : OperationType.CREATE, path);
    }
  },

  deleteAd: async (id: string): Promise<void> => {
    const path = `ads/${id}`;
    try {
      await deleteDoc(doc(db, 'ads', id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  },

  // Products
  getProducts: async (): Promise<Product[]> => {
    const path = 'products';
    try {
      const q = query(collection(db, path), limit(100));
      const snap = await getDocs(q);
      return snap.docs.map((d) => {
        const data = d.data();
        const name = clampStr(data.name, 160);
        return {
          id: d.id,
          name,
          description: clampStr(data.description, 2000),
          price: clampNum(data.price, 0, 1000000),
          codFee: clampNum(data.codFee, 0, 100000),
          onlineFee: clampNum(data.onlineFee, -100000, 100000),
          category: (Object.values(Category).includes(data.category)
            ? data.category
            : Category.COMPONENT) as Category,
          images: resolveProductImages(d.id, name, data.images),
          stock: clampNum(data.stock, 0, 1000000),
          specs: Array.isArray(data.specs) ? data.specs : [],
        };
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  },

  saveProduct: async (product: Product, isEdit: boolean): Promise<Product> => {
    const id = ensureValidId(product.id, 'prod');
    const path = `products/${id}`;
    const base = {
      name: clampStr(product.name, 160, 'Untitled Product'),
      description: clampStr(product.description, 2000),
      price: clampNum(product.price, 0, 1000000),
      codFee: clampNum(product.codFee, 0, 100000),
      onlineFee: clampNum(product.onlineFee, -100000, 100000),
      category: Object.values(Category).includes(product.category)
        ? product.category
        : Category.COMPONENT,
      images: sanitizeImages(product.images),
      stock: clampNum(product.stock, 0, 1000000),
      specs: sanitizeSpecs(product.specs),
    };
    try {
      const ref = doc(db, 'products', id);
      if (isEdit) {
        await updateDoc(ref, { ...base, updatedAt: serverTimestamp() });
      } else {
        await setDoc(ref, {
          id,
          ...base,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      return { id, ...base };
    } catch (error) {
      handleFirestoreError(error, isEdit ? OperationType.UPDATE : OperationType.CREATE, path);
    }
  },

  deleteProduct: async (id: string): Promise<void> => {
    const path = `products/${id}`;
    try {
      await deleteDoc(doc(db, 'products', id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  },

  // Orders
  getOrders: async (isAdminUser: boolean, userId: string): Promise<Order[]> => {
    const path = 'orders';
    try {
      const q = isAdminUser
        ? query(collection(db, path), limit(100))
        : query(collection(db, path), where('userId', '==', userId), limit(50));
      const snap = await getDocs(q);
      const list = snap.docs.map((d) => mapOrderDoc(d.id, d.data() as Record<string, unknown>));
      return list.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  },

  subscribeOrders: (
    isAdminUser: boolean,
    userId: string,
    onData: (list: Order[]) => void,
    onError?: (err: unknown) => void
  ): (() => void) => {
    const path = 'orders';
    const q = isAdminUser
      ? query(collection(db, path), limit(100))
      : query(collection(db, path), where('userId', '==', userId), limit(50));
    return onSnapshot(
      q,
      (snap) => {
        const list = snap.docs
          .map((d) => mapOrderDoc(d.id, d.data() as Record<string, unknown>))
          .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
        onData(list);
      },
      (error) => {
        if (onError) {
          onError(error);
        } else {
          console.error('Orders listener error:', error);
        }
      }
    );
  },

  placeOrder: async (order: Omit<Order, 'id' | 'status' | 'expectedDeliveryDate'>): Promise<Order> => {
    const id = makeDocId('ord');
    const path = `orders/${id}`;
    const expectedDate = new Date();
    expectedDate.setDate(expectedDate.getDate() + 5);

    const cleanItems: OrderItem[] = order.items.slice(0, 50).map((item) => ({
      id: ensureValidId(item.id, 'prod'),
      name: clampStr(item.name, 160, 'Item'),
      price: clampNum(item.price, 0, 1000000),
      quantity: Math.max(1, Math.floor(clampNum(item.quantity, 1, 1000, 1))),
      images: sanitizeImages(item.images),
    }));

    const cleanAddress = sanitizeAddress(order.deliveryAddress);
    const paymentMethod = order.paymentMethod === 'ONLINE' ? 'ONLINE' : 'COD';
    const paymentStatus: PaymentStatus =
      paymentMethod === 'COD'
        ? 'COD_PENDING'
        : order.paymentStatus === 'PENDING_VERIFICATION'
        ? 'PENDING_VERIFICATION'
        : 'AWAITING_PAYMENT';
    const cleanUtr = clampStr(order.utrNumber, 64);
    const payload: Order = {
      id,
      userId: clampStr(order.userId, 128),
      userName: clampStr(order.userName, 120, 'Customer'),
      items: cleanItems,
      totalAmount: clampNum(order.totalAmount, 0, 10000000),
      paymentMethod,
      paymentStatus,
      status: 'Pending',
      date: clampStr(order.date || new Date().toISOString(), 40),
      deliveryAddress: cleanAddress,
      contactNumber: clampStr(order.contactNumber || cleanAddress.phone, 30),
      expectedDeliveryDate: expectedDate.toISOString(),
    };
    if (paymentMethod === 'ONLINE' && paymentStatus === 'PENDING_VERIFICATION') {
      payload.paymentSubmittedAt = clampStr(order.paymentSubmittedAt || new Date().toISOString(), 40);
      if (cleanUtr) {
        payload.utrNumber = cleanUtr;
      }
    }

    try {
      await setDoc(doc(db, 'orders', id), {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return payload;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    }
  },

  submitOrderPayment: async (orderId: string, utrNumber?: string): Promise<void> => {
    const path = `orders/${orderId}`;
    const cleanUtr = clampStr(utrNumber, 64);
    try {
      const payload: Record<string, unknown> = {
        paymentStatus: 'PENDING_VERIFICATION',
        paymentSubmittedAt: new Date().toISOString(),
        updatedAt: serverTimestamp(),
      };
      if (cleanUtr) {
        payload.utrNumber = cleanUtr;
      }
      await updateDoc(doc(db, 'orders', orderId), payload);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  },

  verifyOrderPayment: async (
    orderId: string,
    paymentStatus: 'VERIFIED' | 'REJECTED'
  ): Promise<void> => {
    const path = `orders/${orderId}`;
    try {
      await updateDoc(doc(db, 'orders', orderId), {
        paymentStatus,
        paymentVerifiedAt: new Date().toISOString(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  },

  updateOrderStatus: async (
    orderId: string,
    status: OrderStatus,
    cancellationReason?: string,
    cancelledBy: CancelledBy = 'admin'
  ): Promise<void> => {
    const path = `orders/${orderId}`;
    try {
      const payload: Record<string, unknown> = {
        status,
        updatedAt: serverTimestamp(),
      };
      if (status === 'Cancelled') {
        payload.cancellationReason = normalizeCancellationReason(
          cancellationReason || 'Cancelled by administrator.'
        );
        payload.cancelledBy = cancelledBy;
        payload.cancelledAt = new Date().toISOString();
      } else {
        payload.cancellationReason = deleteField();
        payload.cancelledBy = deleteField();
        payload.cancelledAt = deleteField();
      }
      await updateDoc(doc(db, 'orders', orderId), payload);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  },

  updateOrderExpectedDate: async (orderId: string, dateStr: string): Promise<void> => {
    const path = `orders/${orderId}`;
    try {
      await updateDoc(doc(db, 'orders', orderId), {
        expectedDeliveryDate: clampStr(dateStr, 40),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  },

  cancelOrder: async (
    orderId: string,
    reason: string,
    cancelledBy: CancelledBy = 'user'
  ): Promise<void> => {
    const path = `orders/${orderId}`;
    const cleanReason = normalizeCancellationReason(reason);
    try {
      await updateDoc(doc(db, 'orders', orderId), {
        status: 'Cancelled',
        cancellationReason: cleanReason,
        cancelledBy,
        cancelledAt: new Date().toISOString(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  },

  deleteOrder: async (orderId: string): Promise<void> => {
    const path = `orders/${orderId}`;
    try {
      await deleteDoc(doc(db, 'orders', orderId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  },

  // Wishlist & User Address
  toggleWishlist: async (user: User, productId: string): Promise<User> => {
    const path = `users/${user.id}`;
    const current = Array.isArray(user.wishlist) ? user.wishlist : [];
    const exists = current.includes(productId);
    const updated = exists
      ? current.filter((id) => id !== productId)
      : [...current, productId].slice(0, 100);
    try {
      await updateDoc(doc(db, 'users', user.id), {
        wishlist: updated,
        updatedAt: serverTimestamp(),
      });
      return { ...user, wishlist: updated };
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  },

  saveUserAddress: async (user: User, address: Address): Promise<User> => {
    if (auth.currentUser && !auth.currentUser.emailVerified) {
      throw new Error('Please verify your email address before saving your delivery address.');
    }
    const path = `users/${user.id}`;
    const cleanAddress = sanitizeAddress(address);
    try {
      await updateDoc(doc(db, 'users', user.id), {
        name: cleanAddress.fullName,
        phone: cleanAddress.phone,
        hostelBlock: cleanAddress.hostelBlock,
        address: cleanAddress,
        updatedAt: serverTimestamp(),
      });
      return {
        ...user,
        name: cleanAddress.fullName,
        phone: cleanAddress.phone,
        hostelBlock: cleanAddress.hostelBlock,
        address: cleanAddress,
      };
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  },

  // Verified-Purchase Product Reviews
  getAllReviewRatings: async (): Promise<Record<string, ProductRatingSummary>> => {
    const path = 'reviews';
    try {
      const q = query(collection(db, path), limit(500));
      const snap = await getDocs(q);
      const totals: Record<string, { sum: number; count: number }> = {};
      snap.docs.forEach((d) => {
        const data = d.data() as Record<string, unknown>;
        const productId = clampStr(data.productId, 128);
        const rating = Math.round(clampNum(data.rating, 1, 5, 0));
        if (!productId || rating < 1 || rating > 5) return;
        if (!totals[productId]) totals[productId] = { sum: 0, count: 0 };
        totals[productId].sum += rating;
        totals[productId].count += 1;
      });
      const stats: Record<string, ProductRatingSummary> = {};
      Object.entries(totals).forEach(([productId, { sum, count }]) => {
        stats[productId] = {
          average: Number((sum / count).toFixed(1)),
          count,
        };
      });
      return stats;
    } catch (error) {
      console.warn('Could not load review ratings (ensure updated firestore.rules are deployed):', error);
      return {};
    }
  },

  getProductReviews: async (productId: string): Promise<Review[]> => {
    const cleanProductId = clampStr(productId, 128);
    if (!cleanProductId) return [];
    const path = 'reviews';
    try {
      const q = query(
        collection(db, path),
        where('productId', '==', cleanProductId),
        limit(100)
      );
      const snap = await getDocs(q);
      const reviews = snap.docs
        .map((d) => mapReviewDoc(d.id, d.data() as Record<string, unknown>))
        .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

      // Fetch photos only for reviews that declare attached photos
      await Promise.all(
        reviews.map(async (review) => {
          if (review.photoCount <= 0) return;
          try {
            const photoSnap = await getDocs(
              query(collection(db, 'reviews', review.id, 'photos'), limit(MAX_REVIEW_PHOTOS))
            );
            const photos: ReviewPhoto[] = photoSnap.docs
              .map((pd) => {
                const pdData = pd.data() as Record<string, unknown>;
                const dataUrl = typeof pdData.dataUrl === 'string' ? pdData.dataUrl : '';
                return {
                  id: pd.id,
                  reviewId: review.id,
                  productId: review.productId,
                  userId: clampStr(pdData.userId, 128),
                  dataUrl,
                  order: Math.max(0, Math.min(MAX_REVIEW_PHOTOS - 1, Math.floor(clampNum(pdData.order, 0, MAX_REVIEW_PHOTOS - 1, 0)))),
                };
              })
              .filter((p) => isValidReviewPhotoUrl(p.dataUrl))
              .sort((a, b) => a.order - b.order);
            review.photos = photos;
          } catch (err) {
            console.warn(`Could not load photos for review ${review.id}:`, err);
            review.photos = [];
          }
        })
      );

      return reviews;
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  },

  saveReview: async (input: {
    productId: string;
    orderId: string;
    user: User;
    rating: number;
    title: string;
    comment: string;
    photoDataUrls: string[];
    existingReview?: Review | null;
  }): Promise<Review> => {
    if (auth.currentUser && !auth.currentUser.emailVerified) {
      throw new Error('Please verify your email address before posting a review.');
    }
    const cleanProductId = clampStr(input.productId, 128);
    const cleanOrderId = clampStr(input.existingReview?.orderId || input.orderId, 128);
    const cleanUserId = clampStr(input.user.id, 128);
    const cleanUserName = clampStr(input.user.name, 120, 'Verified Buyer') || 'Verified Buyer';
    const cleanRating = Math.round(clampNum(input.rating, 1, 5, 0));
    const cleanTitle = clampStr(input.title, 140);
    const cleanComment = clampStr(input.comment, 2000);
    const cleanPhotos = (Array.isArray(input.photoDataUrls) ? input.photoDataUrls : [])
      .filter((u) => isValidReviewPhotoUrl(u))
      .slice(0, MAX_REVIEW_PHOTOS);

    if (!cleanProductId || !ID_REGEX.test(cleanProductId)) {
      throw new Error('Invalid product reference.');
    }
    if (!cleanOrderId || !ID_REGEX.test(cleanOrderId)) {
      throw new Error('Only customers with a verified purchase can post a review.');
    }
    if (cleanRating < 1 || cleanRating > 5) {
      throw new Error('Please select a star rating between 1 and 5.');
    }
    if (!cleanTitle) {
      throw new Error('Please add a headline for your review.');
    }
    if (!cleanComment) {
      throw new Error('Please write a description of your experience.');
    }

    const reviewId = input.existingReview?.id || makeReviewId(cleanProductId, cleanUserId);
    const path = `reviews/${reviewId}`;
    const reviewRef = doc(db, 'reviews', reviewId);
    const isEdit = Boolean(input.existingReview);
    const nowIso = input.existingReview?.date || new Date().toISOString();

    try {
      // Check existing photo slots so we never trigger forbidden photo `update` rules
      const existingPhotosMap = new Map<string, string>();
      if (isEdit) {
        const existingPhotoSnap = await getDocs(
          query(collection(db, 'reviews', reviewId, 'photos'), limit(MAX_REVIEW_PHOTOS))
        );
        existingPhotoSnap.docs.forEach((pd) => {
          const pdData = pd.data() as Record<string, unknown>;
          if (typeof pdData.dataUrl === 'string') {
            existingPhotosMap.set(pd.id, pdData.dataUrl);
          }
        });
      }

      // First delete any existing slots that are removed or replaced
      const slotsToDelete: string[] = [];
      existingPhotosMap.forEach((oldUrl, slotId) => {
        const idx = Number(slotId.replace('photo-', ''));
        if (Number.isNaN(idx) || idx >= cleanPhotos.length || cleanPhotos[idx] !== oldUrl) {
          slotsToDelete.push(slotId);
        }
      });

      if (slotsToDelete.length > 0) {
        const deleteBatch = writeBatch(db);
        slotsToDelete.forEach((slotId) => {
          deleteBatch.delete(doc(db, 'reviews', reviewId, 'photos', slotId));
        });
        await deleteBatch.commit();
        slotsToDelete.forEach((slotId) => existingPhotosMap.delete(slotId));
      }

      const batch = writeBatch(db);
      if (isEdit) {
        batch.update(reviewRef, {
          userName: cleanUserName,
          rating: cleanRating,
          title: cleanTitle,
          comment: cleanComment,
          photoCount: cleanPhotos.length,
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.set(reviewRef, {
          id: reviewId,
          productId: cleanProductId,
          orderId: cleanOrderId,
          userId: cleanUserId,
          userName: cleanUserName,
          rating: cleanRating,
          title: cleanTitle,
          comment: cleanComment,
          photoCount: cleanPhotos.length,
          verifiedPurchase: true,
          date: nowIso,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      const savedPhotos: ReviewPhoto[] = [];
      cleanPhotos.forEach((dataUrl, idx) => {
        const photoId = `photo-${idx}`;
        if (!existingPhotosMap.has(photoId)) {
          batch.set(doc(db, 'reviews', reviewId, 'photos', photoId), {
            id: photoId,
            reviewId,
            productId: cleanProductId,
            userId: cleanUserId,
            dataUrl,
            order: idx,
            createdAt: serverTimestamp(),
          });
        }
        savedPhotos.push({
          id: photoId,
          reviewId,
          productId: cleanProductId,
          userId: cleanUserId,
          dataUrl,
          order: idx,
        });
      });

      await batch.commit();

      return {
        id: reviewId,
        productId: cleanProductId,
        orderId: cleanOrderId,
        userId: cleanUserId,
        userName: cleanUserName,
        rating: cleanRating,
        title: cleanTitle,
        comment: cleanComment,
        photoCount: cleanPhotos.length,
        verifiedPurchase: true,
        date: nowIso,
        photos: savedPhotos,
      };
    } catch (error) {
      handleFirestoreError(error, isEdit ? OperationType.UPDATE : OperationType.CREATE, path);
    }
  },

  deleteReview: async (review: Review): Promise<void> => {
    const path = `reviews/${review.id}`;
    try {
      const existingPhotoSnap = await getDocs(
        query(collection(db, 'reviews', review.id, 'photos'), limit(MAX_REVIEW_PHOTOS))
      );
      const batch = writeBatch(db);
      existingPhotoSnap.docs.forEach((pd) => {
        batch.delete(pd.ref);
      });
      batch.delete(doc(db, 'reviews', review.id));
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  },

  // Explicit one-click starter data seeding (Admin only, <= 10 docs)
  seedStarterCatalog: async (): Promise<void> => {
    const path = 'products';
    try {
      const batch = writeBatch(db);
      for (const product of STARTER_PRODUCTS) {
        const ref = doc(db, 'products', product.id);
        batch.set(ref, {
          ...product,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      for (const ad of STARTER_ADS) {
        const ref = doc(db, 'ads', ad.id);
        batch.set(ref, {
          ...ad,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      const settingsRef = doc(db, 'settings', 'store');
      batch.set(settingsRef, {
        adminPhone: ADMIN_PHONE_NUMBER,
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  },

  seedDefaultAds: async (existingIds: string[] = []): Promise<number> => {
    const existing = new Set(existingIds);
    const missing = STARTER_ADS.filter((ad) => !existing.has(ad.id));
    if (missing.length === 0) return 0;

    const path = 'ads';
    try {
      const batch = writeBatch(db);
      for (const ad of missing) {
        batch.set(doc(db, 'ads', ad.id), {
          ...ad,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
      return missing.length;
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  },

  getMissingCatalogCount: (existingIds: string[]): number => {
    const existing = new Set(existingIds);
    return EXPANDED_CATALOG_PRODUCTS.filter((p) => !existing.has(p.id)).length;
  },

  // Adds only missing catalog products in chunks of <= 10 docs (never overwrites existing products)
  addMissingCatalogProducts: async (existingIds: string[]): Promise<number> => {
    const existing = new Set(existingIds);
    const missing = EXPANDED_CATALOG_PRODUCTS.filter((p) => !existing.has(p.id));
    if (missing.length === 0) return 0;

    const path = 'products';
    try {
      for (let i = 0; i < missing.length; i += 10) {
        const chunk = missing.slice(i, i + 10);
        const batch = writeBatch(db);
        for (const product of chunk) {
          const ref = doc(db, 'products', product.id);
          batch.set(ref, {
            ...product,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        await batch.commit();
      }
      return missing.length;
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  },

  // Imports publicly readable products and ads from a previous Firestore database without overwriting existing records
  importFromPreviousDatabase: async (
    sourceProjectId: string,
    sourceDatabaseId: string
  ): Promise<{ productsAdded: number; adsAdded: number; productsSkipped: number; adsSkipped: number }> => {
    const cleanProject = clampStr(sourceProjectId, 128);
    const cleanDb = clampStr(sourceDatabaseId, 128);
    if (!cleanProject || !ID_REGEX.test(cleanProject)) {
      throw new Error('Invalid source project ID.');
    }
    if (!cleanDb || !ID_REGEX.test(cleanDb)) {
      throw new Error('Invalid source database ID.');
    }

    const decodeValue = (val: Record<string, unknown> | undefined): unknown => {
      if (!val || typeof val !== 'object') return undefined;
      if ('stringValue' in val) return val.stringValue;
      if ('integerValue' in val) return Number(val.integerValue);
      if ('doubleValue' in val) return Number(val.doubleValue);
      if ('booleanValue' in val) return Boolean(val.booleanValue);
      if ('nullValue' in val) return null;
      if ('arrayValue' in val) {
        const arr = (val.arrayValue as { values?: Record<string, unknown>[] } | undefined)?.values;
        return Array.isArray(arr) ? arr.map((item) => decodeValue(item)) : [];
      }
      if ('mapValue' in val) {
        const fields = (val.mapValue as { fields?: Record<string, Record<string, unknown>> } | undefined)?.fields || {};
        const out: Record<string, unknown> = {};
        for (const [k, v] of Object.entries(fields)) out[k] = decodeValue(v);
        return out;
      }
      return undefined;
    };

    const fetchCollection = async (collectionId: string): Promise<Array<{ docId: string; data: Record<string, unknown> }>> => {
      const endpoint = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(cleanProject)}/databases/${encodeURIComponent(cleanDb)}/documents:runQuery`;
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          structuredQuery: {
            from: [{ collectionId }],
            limit: 100,
          },
        }),
      });
      if (!response.ok) {
        const errText = await response.text().catch(() => '');
        throw new Error(`Could not read "${collectionId}" from ${cleanProject}/${cleanDb} (HTTP ${response.status}). ${errText.slice(0, 120)}`);
      }
      const rows = (await response.json()) as Array<{ document?: { name?: string; fields?: Record<string, Record<string, unknown>> } }>;
      const docs: Array<{ docId: string; data: Record<string, unknown> }> = [];
      for (const row of rows) {
        const docObj = row?.document;
        if (!docObj?.name || !docObj?.fields) continue;
        const segments = docObj.name.split('/');
        const docId = segments[segments.length - 1];
        const data: Record<string, unknown> = {};
        for (const [key, value] of Object.entries(docObj.fields)) {
          data[key] = decodeValue(value);
        }
        docs.push({ docId, data });
      }
      return docs;
    };

    const [remoteProducts, remoteAds, existingProducts, existingAds] = await Promise.all([
      fetchCollection('products'),
      fetchCollection('ads'),
      dataService.getProducts(),
      dataService.getAds(),
    ]);

    const existingProductIds = new Set(existingProducts.map((p) => p.id));
    const existingAdIds = new Set(existingAds.map((a) => a.id));

    const productsToCreate = remoteProducts
      .map(({ docId, data }) => {
        const id = ensureValidId(typeof data.id === 'string' ? data.id : docId, 'prod');
        const name = clampStr(data.name, 160, 'Untitled Product') || 'Untitled Product';
        const category = Object.values(Category).includes(data.category as Category)
          ? (data.category as Category)
          : Category.COMPONENT;
        const resolvedImages = resolveProductImages(id, name, data.images);
        return {
          id,
          name,
          description: clampStr(data.description, 2000),
          price: clampNum(data.price, 0, 1000000),
          codFee: clampNum(data.codFee, 0, 100000),
          onlineFee: clampNum(data.onlineFee, -100000, 100000),
          category,
          images: sanitizeImages(resolvedImages),
          stock: clampNum(data.stock, 0, 1000000),
          specs: sanitizeSpecs(Array.isArray(data.specs) ? (data.specs as string[]) : []),
        };
      })
      .filter((p) => !existingProductIds.has(p.id));

    const adsToCreate = remoteAds
      .map(({ docId, data }) => {
        const id = ensureValidId(typeof data.id === 'string' ? data.id : docId, 'ad');
        const rawType = data.type === 'image' || data.type === 'video' ? data.type : 'gradient';
        return {
          id,
          title: clampStr(data.title, 120, 'Featured') || 'Featured',
          quote: clampStr(data.quote, 200),
          description: clampStr(data.description, 500),
          cta: clampStr(data.cta, 60, 'Shop Now') || 'Shop Now',
          link: clampStr(data.link, 500, '/') || '/',
          type: rawType as Ad['type'],
          source: clampStr(data.source, 2000),
          icon: clampStr(data.icon, 16, '✨'),
        };
      })
      .filter((a) => !existingAdIds.has(a.id));

    try {
      for (let i = 0; i < productsToCreate.length; i += 10) {
        const chunk = productsToCreate.slice(i, i + 10);
        const batch = writeBatch(db);
        for (const product of chunk) {
          batch.set(doc(db, 'products', product.id), {
            ...product,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        await batch.commit();
      }
      for (let i = 0; i < adsToCreate.length; i += 10) {
        const chunk = adsToCreate.slice(i, i + 10);
        const batch = writeBatch(db);
        for (const ad of chunk) {
          batch.set(doc(db, 'ads', ad.id), {
            ...ad,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        await batch.commit();
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'products');
    }

    return {
      productsAdded: productsToCreate.length,
      adsAdded: adsToCreate.length,
      productsSkipped: remoteProducts.length - productsToCreate.length,
      adsSkipped: remoteAds.length - adsToCreate.length,
    };
  },

  // Seasonal Button Themes (Public Read, Admin Write)
  getButtonThemes: async (): Promise<ButtonTheme[]> => {
    const path = 'buttonThemes';
    try {
      const snap = await getDocs(query(collection(db, 'buttonThemes'), limit(50)));
      const validPresets: SeasonalPreset[] = [
        'none',
        'frost_santa',
        'diwali_diya',
        'new_year',
        'circuit_frost',
        'spring_sakura',
      ];
      return snap.docs.map((d) => {
        const data = d.data();
        const preset: SeasonalPreset = validPresets.includes(data.preset) ? data.preset : 'none';
        const orbitDirection: OrbitDirection = data.orbitDirection === 'cw' ? 'cw' : 'ccw';
        const speed = Number(data.orbitSpeedSec);
        return {
          id: clampStr(data.id || d.id, 128),
          label: clampStr(data.label, 80) || d.id,
          buttonText: clampStr(data.buttonText, 40) || '',
          preset,
          enabled: Boolean(data.enabled),
          animationEnabled: data.animationEnabled !== false,
          orbitDirection,
          orbitSpeedSec: Number.isFinite(speed) ? Math.min(24, Math.max(4, speed)) : 8,
        };
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  },

  saveButtonTheme: async (theme: ButtonTheme): Promise<void> => {
    const safeId = clampStr(theme.id, 128).replace(/[^a-zA-Z0-9_-]/g, '_');
    if (!safeId) {
      throw new Error('Button ID must contain letters, numbers, underscores, or hyphens.');
    }
    const path = `buttonThemes/${safeId}`;
    try {
      const ref = doc(db, 'buttonThemes', safeId);
      const snap = await getDoc(ref);
      const speed = Number(theme.orbitSpeedSec);
      const clampedSpeed = Number.isFinite(speed) ? Math.min(24, Math.max(4, speed)) : 8;
      const baseFields: Record<string, unknown> = {
        label: clampStr(theme.label, 80) || safeId,
        buttonText: clampStr(theme.buttonText, 40),
        preset: theme.preset,
        enabled: Boolean(theme.enabled),
        animationEnabled: Boolean(theme.animationEnabled),
        orbitDirection: theme.orbitDirection === 'cw' ? 'cw' : 'ccw',
        orbitSpeedSec: clampedSpeed,
        updatedAt: serverTimestamp(),
      };
      if (snap.exists()) {
        await updateDoc(ref, baseFields);
      } else {
        await setDoc(ref, {
          id: safeId,
          ...baseFields,
          createdAt: serverTimestamp(),
        });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  },

  deleteButtonTheme: async (buttonId: string): Promise<void> => {
    const safeId = clampStr(buttonId, 128);
    const path = `buttonThemes/${safeId}`;
    try {
      await deleteDoc(doc(db, 'buttonThemes', safeId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  },
};

// --- Gemini Service (via server-side proxy) ---
export const geminiService = {
  generateIdeaTitles: async (domain: string, theme: string, context: string): Promise<string[]> => {
    const response = await fetch('/api/ideas/titles', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ domain, theme, context }),
    });
    const data = await response.json().catch(() => null);
    if (!response.ok) {
      throw new Error(data?.error || 'Failed to generate ideas. Please try again.');
    }
    if (Array.isArray(data?.titles)) {
      return data.titles;
    }
    throw new Error('Unexpected response while generating ideas.');
  },

  generateProjectDetail: async (title: string): Promise<string> => {
    const response = await fetch('/api/ideas/detail', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title }),
    });
    const data = await response.json().catch(() => null);
    if (!response.ok) {
      throw new Error(data?.error || 'Failed to load project details. Please try again.');
    }
    if (typeof data?.html === 'string') {
      return data.html;
    }
    throw new Error('Unexpected response while loading project details.');
  },
};
