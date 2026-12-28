import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { Product, ProductRatingSummary } from '../types';

const SITE_NAME = 'Still Searching';
const SITE_URL = 'https://stillsearching.in';
const DEFAULT_TITLE = 'Still Searching — Electronics Components & Student Projects';
const DEFAULT_DESCRIPTION =
  'Shop electronics components, Arduino & ESP32 modules, sensors, DIY tools, and ready-made student projects with fast delivery from Still Searching.';
const DEFAULT_IMAGE = `${SITE_URL}/images/electronics_default.jpg`;

function setMetaTag(attr: 'name' | 'property', key: string, content: string): void {
  let el = document.head.querySelector(`meta[${attr}="${key}"]`) as HTMLMetaElement | null;
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function setCanonical(url: string): void {
  let link = document.head.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
  if (!link) {
    link = document.createElement('link');
    link.setAttribute('rel', 'canonical');
    document.head.appendChild(link);
  }
  link.setAttribute('href', url);
}

function toAbsoluteUrl(src: string | undefined): string {
  if (!src) return DEFAULT_IMAGE;
  if (/^https?:\/\//i.test(src)) return src;
  return `${SITE_URL}${src.startsWith('/') ? '' : '/'}${src}`;
}

function truncateDescription(text: string, maxLen = 158): string {
  const cleaned = text.replace(/\s+/g, ' ').trim();
  if (cleaned.length <= maxLen) return cleaned;
  return `${cleaned.slice(0, maxLen - 3).trimEnd()}...`;
}

interface RouteMeta {
  title: string;
  description: string;
  robots: string;
}

function getRouteMeta(pathname: string): RouteMeta {
  if (pathname === '/') {
    return {
      title: DEFAULT_TITLE,
      description: DEFAULT_DESCRIPTION,
      robots: 'index, follow, max-image-preview:large',
    };
  }
  if (pathname === '/ideas') {
    return {
      title: 'AI Project Idea Generator | Still Searching',
      description:
        'Generate practical college electronics, IoT, robotics, and automation project ideas with component lists and build guides on Still Searching.',
      robots: 'index, follow, max-image-preview:large',
    };
  }
  if (pathname.startsWith('/product/')) {
    return {
      title: `Product Details | ${SITE_NAME}`,
      description: DEFAULT_DESCRIPTION,
      robots: 'index, follow, max-image-preview:large',
    };
  }
  if (pathname === '/login') {
    return {
      title: `Sign In | ${SITE_NAME}`,
      description: 'Sign in to your Still Searching account to place orders, track deliveries, and manage your wishlist.',
      robots: 'noindex, follow',
    };
  }
  if (pathname === '/register') {
    return {
      title: `Create Account | ${SITE_NAME}`,
      description: 'Create a free Still Searching account to order electronics components and ready-made student projects.',
      robots: 'noindex, follow',
    };
  }
  if (pathname === '/cart') {
    return { title: `Shopping Cart | ${SITE_NAME}`, description: DEFAULT_DESCRIPTION, robots: 'noindex, nofollow' };
  }
  if (pathname === '/wishlist') {
    return { title: `My Wishlist | ${SITE_NAME}`, description: DEFAULT_DESCRIPTION, robots: 'noindex, nofollow' };
  }
  if (pathname === '/checkout' || pathname.startsWith('/payment')) {
    return { title: `Checkout | ${SITE_NAME}`, description: DEFAULT_DESCRIPTION, robots: 'noindex, nofollow' };
  }
  if (pathname.startsWith('/order-confirmation')) {
    return { title: `Order Confirmed | ${SITE_NAME}`, description: DEFAULT_DESCRIPTION, robots: 'noindex, nofollow' };
  }
  if (pathname === '/orders' || pathname.startsWith('/order/')) {
    return { title: `My Orders | ${SITE_NAME}`, description: DEFAULT_DESCRIPTION, robots: 'noindex, nofollow' };
  }
  if (pathname === '/profile') {
    return { title: `My Profile | ${SITE_NAME}`, description: DEFAULT_DESCRIPTION, robots: 'noindex, nofollow' };
  }
  if (pathname.startsWith('/admin')) {
    return { title: `Admin Console | ${SITE_NAME}`, description: DEFAULT_DESCRIPTION, robots: 'noindex, nofollow' };
  }
  return {
    title: DEFAULT_TITLE,
    description: DEFAULT_DESCRIPTION,
    robots: 'index, follow, max-image-preview:large',
  };
}

/** Keeps document title, meta tags, canonical URL, and robots directives aligned with the active route. */
export const RouteSeoManager: React.FC = () => {
  const { pathname } = useLocation();

  useEffect(() => {
    const meta = getRouteMeta(pathname);
    document.title = meta.title;
    setMetaTag('name', 'description', meta.description);
    setMetaTag('name', 'robots', meta.robots);
    setMetaTag('property', 'og:site_name', SITE_NAME);
    setMetaTag('property', 'og:title', meta.title);
    setMetaTag('property', 'og:description', meta.description);
    setMetaTag('property', 'og:url', `${SITE_URL}/`);
    setMetaTag('property', 'og:image', DEFAULT_IMAGE);
    setMetaTag('name', 'twitter:title', meta.title);
    setMetaTag('name', 'twitter:description', meta.description);
    setMetaTag('name', 'twitter:image', DEFAULT_IMAGE);
    setCanonical(`${SITE_URL}/`);
  }, [pathname]);

  return null;
};

const PRODUCT_JSONLD_ID = 'ss-product-jsonld';

/** Injects product-specific metadata and Product + BreadcrumbList JSON-LD for active product pages. */
export const ProductSeo: React.FC<{
  product: Product;
  ratingSummary: ProductRatingSummary;
}> = ({ product, ratingSummary }) => {
  useEffect(() => {
    const title = `${product.name} | ${SITE_NAME}`;
    const desc = truncateDescription(
      product.description || `Buy ${product.name} (${product.category}) at Still Searching.`
    );
    const image = toAbsoluteUrl(product.images?.[0]);
    const productUrl = `${SITE_URL}/#/product/${encodeURIComponent(product.id)}`;

    document.title = title;
    setMetaTag('name', 'description', desc);
    setMetaTag('name', 'robots', 'index, follow, max-image-preview:large');
    setMetaTag('property', 'og:site_name', SITE_NAME);
    setMetaTag('property', 'og:type', 'product');
    setMetaTag('property', 'og:title', title);
    setMetaTag('property', 'og:description', desc);
    setMetaTag('property', 'og:url', productUrl);
    setMetaTag('property', 'og:image', image);
    setMetaTag('name', 'twitter:title', title);
    setMetaTag('name', 'twitter:description', desc);
    setMetaTag('name', 'twitter:image', image);

    const productSchema: Record<string, unknown> = {
      '@type': 'Product',
      name: product.name,
      description: desc,
      image: (product.images || []).map(toAbsoluteUrl),
      sku: product.id,
      category: product.category,
      brand: {
        '@type': 'Brand',
        name: SITE_NAME,
      },
      offers: {
        '@type': 'Offer',
        url: productUrl,
        priceCurrency: 'INR',
        price: Number(product.price) || 0,
        availability:
          product.stock > 0 ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
        seller: {
          '@type': 'Organization',
          name: SITE_NAME,
        },
      },
    };

    if (ratingSummary.count > 0 && ratingSummary.average > 0) {
      productSchema.aggregateRating = {
        '@type': 'AggregateRating',
        ratingValue: ratingSummary.average,
        reviewCount: ratingSummary.count,
      };
    }

    const breadcrumbSchema = {
      '@type': 'BreadcrumbList',
      itemListElement: [
        {
          '@type': 'ListItem',
          position: 1,
          name: SITE_NAME,
          item: `${SITE_URL}/`,
        },
        {
          '@type': 'ListItem',
          position: 2,
          name: product.category,
          item: `${SITE_URL}/`,
        },
        {
          '@type': 'ListItem',
          position: 3,
          name: product.name,
          item: productUrl,
        },
      ],
    };

    let script = document.getElementById(PRODUCT_JSONLD_ID) as HTMLScriptElement | null;
    if (!script) {
      script = document.createElement('script');
      script.id = PRODUCT_JSONLD_ID;
      script.type = 'application/ld+json';
      document.head.appendChild(script);
    }
    script.textContent = JSON.stringify({
      '@context': 'https://schema.org',
      '@graph': [productSchema, breadcrumbSchema],
    });

    return () => {
      document.getElementById(PRODUCT_JSONLD_ID)?.remove();
      setMetaTag('property', 'og:type', 'website');
    };
  }, [product, ratingSummary.average, ratingSummary.count]);

  return null;
};
