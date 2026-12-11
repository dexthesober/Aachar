import { siteConfig } from '../../config/site.ts';
import type { BlogRecipeData } from '../../db/schema.ts';

export function buildOrganizationJsonLd(baseUrl: string = siteConfig.url) {
  const base = baseUrl.replace(/\/+$/, '');
  return {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: siteConfig.brandName,
    legalName: siteConfig.legalName,
    url: base,
    logo: `${base}/pwa-512x512.png`,
    sameAs: [
      siteConfig.socialLinks.instagram,
      siteConfig.socialLinks.facebook,
      siteConfig.socialLinks.youtube,
    ],
    contactPoint: {
      '@type': 'ContactPoint',
      telephone: siteConfig.phone,
      contactType: 'customer service',
      email: siteConfig.supportEmail,
      areaServed: 'IN',
      availableLanguage: ['English', 'Hindi'],
    },
  };
}

export function buildWebSiteJsonLd(baseUrl: string = siteConfig.url) {
  const base = baseUrl.replace(/\/+$/, '');
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: siteConfig.brandName,
    url: base,
    potentialAction: {
      '@type': 'SearchAction',
      target: {
        '@type': 'EntryPoint',
        urlTemplate: `${base}/search?q={search_term_string}`,
      },
      'query-input': 'required name=search_term_string',
    },
  };
}

export function buildLocalBusinessJsonLd(baseUrl: string = siteConfig.url) {
  const base = baseUrl.replace(/\/+$/, '');
  return {
    '@context': 'https://schema.org',
    '@type': 'LocalBusiness',
    name: `${siteConfig.brandName} — Jaipur Flagship Kitchen & Tasting Room`,
    image: `${base}/src/assets/images/hero_rana_aachar_1796205206534.jpg`,
    '@id': `${base}/#localbusiness`,
    url: `${base}/contact`,
    telephone: siteConfig.phone,
    email: siteConfig.supportEmail,
    priceRange: '₹₹',
    address: {
      '@type': 'PostalAddress',
      streetAddress: 'B-42, Heritage Spice Courtyard, C-Scheme',
      addressLocality: 'Jaipur',
      addressRegion: 'RJ',
      postalCode: '302001',
      addressCountry: 'IN',
    },
    geo: {
      '@type': 'GeoCoordinates',
      latitude: 26.9124,
      longitude: 75.7873,
    },
    openingHoursSpecification: [
      {
        '@type': 'OpeningHoursSpecification',
        dayOfWeek: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
        opens: '09:30',
        closes: '19:00',
      },
    ],
  };
}

export function buildBreadcrumbJsonLd(items: Array<{ name: string; url: string }>) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, idx) => ({
      '@type': 'ListItem',
      position: idx + 1,
      name: item.name,
      item: item.url,
    })),
  };
}

export function buildFaqPageJsonLd(items: Array<{ q: string; a: string }>) {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: items.map((item) => ({
      '@type': 'Question',
      name: item.q,
      acceptedAnswer: {
        '@type': 'Answer',
        text: item.a,
      },
    })),
  };
}

export function buildItemListJsonLd(params: {
  name: string;
  url: string;
  items: Array<{ name: string; url: string; image?: string }>;
}) {
  return {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name: params.name,
    url: params.url,
    numberOfItems: params.items.length,
    itemListElement: params.items.map((item, idx) => ({
      '@type': 'ListItem',
      position: idx + 1,
      name: item.name,
      url: item.url,
      ...(item.image ? { image: item.image } : {}),
    })),
  };
}

export function buildProductJsonLd(params: {
  name: string;
  description: string;
  images: string[];
  sku: string;
  price: number;
  inStock: boolean;
  canonicalUrl: string;
  ratingValue: string | number;
  reviewCount: number;
  reviews?: Array<{
    authorName: string;
    createdAt: string;
    title: string;
    comment: string;
    rating: number;
  }>;
}) {
  return {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: params.name,
    image: params.images,
    description: params.description,
    sku: params.sku,
    brand: { '@type': 'Brand', name: siteConfig.brandName },
    aggregateRating: {
      '@type': 'AggregateRating',
      ratingValue: params.ratingValue,
      reviewCount: Math.max(1, params.reviewCount),
    },
    offers: {
      '@type': 'Offer',
      url: params.canonicalUrl,
      priceCurrency: 'INR',
      price: params.price,
      availability: params.inStock
        ? 'https://schema.org/InStock'
        : 'https://schema.org/OutOfStock',
    },
    ...(params.reviews && params.reviews.length > 0
      ? {
          review: params.reviews.slice(0, 5).map((r) => ({
            '@type': 'Review',
            author: { '@type': 'Person', name: r.authorName },
            datePublished: r.createdAt,
            name: r.title,
            reviewBody: r.comment,
            reviewRating: {
              '@type': 'Rating',
              ratingValue: r.rating,
              bestRating: 5,
              worstRating: 1,
            },
          })),
        }
      : {}),
  };
}

export function buildArticleJsonLd(params: {
  headline: string;
  description: string;
  image: string;
  authorName: string;
  datePublished: string;
  dateModified?: string;
  url: string;
  baseUrl?: string;
}) {
  const base = (params.baseUrl || siteConfig.url).replace(/\/+$/, '');
  return {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: params.headline,
    description: params.description,
    image: [params.image.startsWith('http') ? params.image : `${base}${params.image}`],
    author: {
      '@type': 'Person',
      name: params.authorName,
    },
    publisher: {
      '@type': 'Organization',
      name: siteConfig.brandName,
      logo: {
        '@type': 'ImageObject',
        url: `${base}/pwa-512x512.png`,
      },
    },
    datePublished: params.datePublished,
    dateModified: params.dateModified || params.datePublished,
    mainEntityOfPage: {
      '@type': 'WebPage',
      '@id': params.url,
    },
  };
}

export function buildRecipeJsonLd(params: {
  name: string;
  description: string;
  image: string;
  authorName: string;
  datePublished: string;
  recipe: BlogRecipeData;
  baseUrl?: string;
}) {
  const base = (params.baseUrl || siteConfig.url).replace(/\/+$/, '');
  return {
    '@context': 'https://schema.org',
    '@type': 'Recipe',
    name: params.name,
    description: params.description,
    image: [params.image.startsWith('http') ? params.image : `${base}${params.image}`],
    author: { '@type': 'Person', name: params.authorName },
    datePublished: params.datePublished,
    prepTime: params.recipe.prepTime,
    cookTime: params.recipe.cookTime,
    totalTime: params.recipe.totalTime,
    recipeYield: params.recipe.recipeYield,
    recipeCategory: params.recipe.recipeCategory,
    recipeCuisine: params.recipe.recipeCuisine,
    keywords: (params.recipe.keywords || []).join(', '),
    recipeIngredient: params.recipe.ingredients,
    recipeInstructions: params.recipe.instructions.map((step, idx) => ({
      '@type': 'HowToStep',
      position: idx + 1,
      text: step,
    })),
  };
}

export function validateJsonLdSchema(node: Record<string, unknown>): {
  valid: boolean;
  type: string;
  errors: string[];
} {
  const errors: string[] = [];
  if (node['@context'] !== 'https://schema.org') {
    errors.push('Missing or invalid @context');
  }
  const type = String(node['@type'] || '');
  if (!type) {
    errors.push('Missing @type');
    return { valid: false, type: 'Unknown', errors };
  }

  switch (type) {
    case 'Organization':
      if (!node.name || !node.url) errors.push('Organization requires name and url');
      break;
    case 'WebSite':
      if (!node.name || !node.url) errors.push('WebSite requires name and url');
      break;
    case 'LocalBusiness':
      if (!node.name || !node.address || !node.telephone) {
        errors.push('LocalBusiness requires name, address, and telephone');
      }
      break;
    case 'Product': {
      const offers = node.offers as Record<string, unknown> | undefined;
      if (!node.name || !offers || offers.price === undefined || !offers.priceCurrency) {
        errors.push('Product requires name and offers(price, priceCurrency)');
      }
      break;
    }
    case 'BreadcrumbList':
      if (!Array.isArray(node.itemListElement) || node.itemListElement.length === 0) {
        errors.push('BreadcrumbList requires non-empty itemListElement');
      }
      break;
    case 'FAQPage':
      if (!Array.isArray(node.mainEntity) || node.mainEntity.length === 0) {
        errors.push('FAQPage requires non-empty mainEntity');
      }
      break;
    case 'Article':
      if (!node.headline || !node.author || !node.datePublished) {
        errors.push('Article requires headline, author, and datePublished');
      }
      break;
    case 'Recipe':
      if (
        !node.name ||
        !Array.isArray(node.recipeIngredient) ||
        node.recipeIngredient.length === 0 ||
        !Array.isArray(node.recipeInstructions) ||
        node.recipeInstructions.length === 0
      ) {
        errors.push('Recipe requires name, recipeIngredient, and recipeInstructions');
      }
      break;
    case 'ItemList':
      if (!Array.isArray(node.itemListElement)) {
        errors.push('ItemList requires itemListElement array');
      }
      break;
    default:
      break;
  }

  return { valid: errors.length === 0, type, errors };
}
