export interface SiteSocialLinks {
  instagram: string;
  facebook: string;
  youtube: string;
  whatsapp: string;
}

export const siteConfig = {
  brandName: 'Rana Aachar',
  brandNameHi: 'राणा अचार',
  legalName: 'Rana Aachar Foods Pvt. Ltd.',
  tagline: 'Ghar Jaisa Swaad · Sun-Cured Since 1984',
  description:
    'Authentic homemade Indian pickles, chutneys, murabbas, and festive gift hampers crafted in small batches in Jaipur with cold-pressed mustard oil and zero preservatives.',
  url: 'https://ranaaachar.in',
  supportEmail: 'namaste@ranaaachar.in',
  wholesaleEmail: 'wholesale@ranaaachar.in',
  phone: '+91 98290 44112',
  whatsappNumber: '919829044112',
  whatsappUrl: 'https://wa.me/919829044112?text=Namaste%20Rana%20Aachar!',
  kitchenAddress: 'B-42, Heritage Spice Courtyard, C-Scheme, Jaipur, Rajasthan 302001',
  fssaiNumber: '12224027000814',
  gstin: '08AABCR4921M1Z5',
  currency: 'INR',
  freeShippingThreshold: 699,
  standardShippingFee: 60,
  expressShippingFee: 130,
  codFee: 40,
  socialLinks: {
    instagram: 'https://instagram.com/ranaaachar',
    facebook: 'https://facebook.com/ranaaachar',
    youtube: 'https://youtube.com/@ranaaachar',
    whatsapp: 'https://wa.me/919829044112?text=Namaste%20Rana%20Aachar!',
  } satisfies SiteSocialLinks,
  defaultAnnouncements: [
    'Free Pan-India Shipping above ₹699 · Use code RANA10 for 10% off',
    'Summer Ramkela Mango & Banarasi Lal Mirch Batches Freshly Sun-Cured',
    'NRI Travel-Safe Leak-Lock Gift Hampers — Ready for Domestic & International Flights',
  ],
  paymentMethods: ['UPI', 'Visa', 'Mastercard', 'RuPay', 'NetBanking', 'COD'],
  trustMarkers: [
    { label: 'FSSAI Certified Kitchen', sub: 'Lic. 12224027000814' },
    { label: '100% Homemade', sub: 'Sun-cured in Jaipur' },
    { label: 'Zero Preservatives', sub: 'No vinegar or Class II additives' },
    { label: 'Secure Payments', sub: '256-bit SSL · Razorpay & COD' },
  ],
  analytics: {
    gaMeasurementId:
      (typeof import.meta !== 'undefined' ? import.meta.env?.VITE_GA_MEASUREMENT_ID : '') ||
      (typeof process !== 'undefined' ? process.env?.VITE_GA_MEASUREMENT_ID : '') ||
      '',
    metaPixelId:
      (typeof import.meta !== 'undefined' ? import.meta.env?.VITE_META_PIXEL_ID : '') ||
      (typeof process !== 'undefined' ? process.env?.VITE_META_PIXEL_ID : '') ||
      '',
  },
} as const;
