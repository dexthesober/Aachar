import { count, eq } from 'drizzle-orm';
import { db } from './index.ts';
import {
  blogCategories,
  blogPosts,
  blogTags,
  faqCategories,
  faqItems,
  redirects,
  settings,
  staticPages,
  type BlogRecipeData,
} from './schema.ts';

const IMG_HERO = '/src/assets/images/hero_rana_aachar_1796205206534.jpg';
const IMG_MANGO = '/src/assets/images/product_mango_achar_1796205207440.jpg';
const IMG_GARLIC_CHILLI = '/src/assets/images/product_garlic_chilli_1796205208067.jpg';
const IMG_NIMBU_AMLA = '/src/assets/images/product_nimbu_amla_1796205208921.jpg';
const IMG_GIFT = '/src/assets/images/product_gift_hamper_1796205208562.jpg';
const IMG_STORY = '/src/assets/images/story_sun_curing_1796205210420.jpg';
const IMG_WINTER_PICKLES = '/src/assets/images/product_garlic_chilli_1796205208067.jpg';
const IMG_SPICE_GRIND = '/src/assets/images/story_sun_curing_1796205210420.jpg';
const IMG_ABOUT_BARNIS = '/src/assets/images/hero_rana_aachar_1796205206534.jpg';

const REVIEWED_DATE = new Date('2026-04-01T00:00:00Z');

interface StaticPageSeedSpec {
  slug: string;
  title: string;
  subtitle: string;
  heroImage: string;
  ogImage: string;
  isLegalDraft: boolean;
  seoTitle: string;
  seoDescription: string;
  contentHtml: string;
}

const PHASE9_STATIC_PAGES: StaticPageSeedSpec[] = [
  {
    slug: 'about',
    title: 'Our Family Legacy · Est. 1984',
    subtitle:
      'Three generations of Rajasthani pickle-making in Jaipur — sun-cured in glazed ceramic barnis with zero synthetic preservatives.',
    heroImage: IMG_ABOUT_BARNIS,
    ogImage: '/api/og/page/about.svg',
    isLegalDraft: false,
    seoTitle: 'Our Heritage Story | Rana Aachar Jaipur Since 1984',
    seoDescription:
      'Discover how Rana Aachar has sun-cured authentic homemade pickles in Jaipur since 1984 using Alwar mustard oil and whole heirloom spices.',
    contentHtml: `
      <h2>Born on a Sunlit Jaipur Terrace</h2>
      <p>Rana Aachar began in the summer of 1984 when Savitri Devi Rana prepared small batches of Ramkela raw mango pickle on her C-Scheme rooftop terrace in Jaipur. Neighbours, family physicians, and relatives travelling overseas kept returning for jars that smelled unmistakably of slow-roasted fenugreek, wild hing, and cold-pressed Alwar mustard oil.</p>
      <h2>Why Ceramic Barnis &amp; 21 Days of Sunlight Matter</h2>
      <p>Industrial factories cut corners with acetic acid and sodium benzoate to mimic sourness overnight. We reject shortcuts. Every harvest batch of mangoes, chillies, and winter roots is washed, hand-chopped, salted on cotton sheets under open Jaipur sun, and left to mature naturally in heavy stoneware ceramic barnis for up to 21 days.</p>
      <h2>Direct Farm &amp; Mandi Sourcing</h2>
      <ul>
        <li><strong>Ramkela &amp; Deshi Kairi:</strong> Harvested crisp at early summer maturity from orchards around Saharanpur and Sawai Madhopur.</li>
        <li><strong>Kacchi Ghani Mustard Oil:</strong> Single-cold-pressed in small wooden kolhus in Alwar, Rajasthan for clean pungency without harsh bitterness.</li>
        <li><strong>Banarasi &amp; Mathania Chillies:</strong> Sun-dried whole pods stone-pounded fresh for every batch rather than bought as pre-ground powder.</li>
        <li><strong>Pratapgarh Wild Amla &amp; Kagzi Nimbu:</strong> Selected from orchard collectives supporting zero-oil curing and festive murabba simmering.</li>
      </ul>
      <h2>Food Safety &amp; Heritage Kitchen Standards</h2>
      <p>Every jar leaves our FSSAI-licensed kitchen (Lic. No. 12224027000814) batch-coded, moisture-checked, and double-sealed with food-grade induction foil liners so homemade warmth arrives intact anywhere in India or abroad.</p>
    `,
  },
  {
    slug: 'faq',
    title: 'Frequently Asked Questions',
    subtitle:
      'Everything you need to know about our 21-day natural sun-curing process, shelf life, NRI travel seals, and pan-India shipping.',
    heroImage: IMG_STORY,
    ogImage: '/api/og/page/faq.svg',
    isLegalDraft: false,
    seoTitle: 'FAQs — Shelf Life, NRI Packing, Delivery & Storage | Rana Aachar',
    seoDescription:
      'Answers on preservative-free sun curing, glass jar shelf life, zero-oil Jain jars, COD eligibility, and pan-India courier timelines.',
    contentHtml: `
      <h2>Kitchen Craft &amp; Pantry Care</h2>
      <p>Browse our categorized answers below. Every Rana Aachar jar is packed fresh from our Jaipur courtyard without artificial preservatives, synthetic vinegar, or chemical stabilizers.</p>
    `,
  },
  {
    slug: 'shipping',
    title: 'Shipping & Delivery Policy',
    subtitle:
      'Same-week courtyard batch dispatch, double-cushioned glass jar packaging, and pan-India courier timelines.',
    heroImage: IMG_GIFT,
    ogImage: '/api/og/page/shipping.svg',
    isLegalDraft: true,
    seoTitle: 'Shipping Policy — Pan-India Dispatch & NRI Packaging | Rana Aachar',
    seoDescription:
      'Free shipping above ₹699, dispatch timelines from Jaipur, honeycomb glass-jar protection, and metro/tier-2 courier estimates.',
    contentHtml: `
      <h2>1. Order Processing &amp; Dispatch Timelines</h2>
      <p>Orders confirmed before 2:00 PM IST on working days (Monday to Saturday) are hand-packed and handed over to our courier partners within 24 hours from our Jaipur Heritage Kitchen. Custom festive hampers or corporate gift boxes above 10 sets require 48 working hours for personalized greeting card printing.</p>
      <h2>2. Shipping Charges &amp; Free Delivery</h2>
      <ul>
        <li><strong>Complimentary Standard Shipping:</strong> All prepaid and eligible COD orders of ₹699 or above ship free pan-India.</li>
        <li><strong>Orders Below ₹699:</strong> Standard surface delivery carries a flat ₹60 packaging and transit fee.</li>
        <li><strong>Express Air Delivery:</strong> Available across major metros and serviceable air pincodes at ₹130 (1–3 business days).</li>
        <li><strong>Cash on Delivery (COD):</strong> Supported up to ₹5,000 on eligible pincodes with a flat ₹40 courier collection fee.</li>
      </ul>
      <h2>3. Estimated Transit Times</h2>
      <ul>
        <li><strong>Jaipur &amp; Rajasthan:</strong> 1–2 business days</li>
        <li><strong>Delhi NCR, Mumbai, Pune, Ahmedabad &amp; Chandigarh:</strong> 2–4 business days</li>
        <li><strong>Bengaluru, Hyderabad, Chennai, Kolkata &amp; Kochi:</strong> 3–5 business days</li>
        <li><strong>North-East, J&amp;K &amp; Remote Pincodes:</strong> 5–7 business days via India Post / BlueDart surface</li>
      </ul>
      <h2>4. Shockproof Glass Jar &amp; NRI Travel Packaging</h2>
      <p>Every glass jar is sealed with an inner food-grade induction foil liner, shrink-wrapped neck sleeve, double-wall corrugated sleeve, and honeycomb paper cushioning. Orders specifically marked for NRI travel receive secondary zip-seal leak pouches at no extra charge.</p>
      <h2>5. Tracking &amp; Delivery Failures</h2>
      <p>Live AWB tracking links are emailed and shared on WhatsApp (if opted in) as soon as your parcel leaves C-Scheme, Jaipur. In case a courier returns an undelivered parcel due to an unreachable phone number or incomplete address, our kitchen team contacts you within 24 hours to arrange re-dispatch.</p>
    `,
  },
  {
    slug: 'returns',
    title: 'Returns, Breakage & Refunds Policy',
    subtitle:
      '48-hour transit breakage guarantee, fair food-hygiene standards, and swift Razorpay / UPI refunds.',
    heroImage: IMG_HERO,
    ogImage: '/api/og/page/returns.svg',
    isLegalDraft: true,
    seoTitle: 'Returns & Refunds Policy | Rana Aachar',
    seoDescription:
      '48-hour broken jar replacement guarantee, hygienic food non-return rules, and refund timelines to UPI, cards, and bank accounts.',
    contentHtml: `
      <h2>1. Food Safety &amp; Hygiene Principle</h2>
      <p>Because Rana Aachar pickles, chutneys, and murabbas are preservative-free artisanal food products, opened or unsealed jars cannot be accepted back once delivered. This strict policy protects every household against tampered food stock.</p>
      <h2>2. 48-Hour Transit Breakage &amp; Spoilage Guarantee</h2>
      <p>If any jar arrives cracked, leaked, or damaged in transit, or if you ever receive an incorrect flavour/weight, you are covered by our unconditional 48-hour guarantee:</p>
      <ul>
        <li>Click 2 clear photos (showing the outer carton label and the damaged jar/seal) within <strong>48 hours of delivery</strong>.</li>
        <li>Raise a request from <strong>Account &rarr; My Orders &rarr; Request Replacement</strong>, or WhatsApp us on <strong>+91 98290 44112</strong>, or email <strong>namaste@ranaaachar.in</strong>.</li>
        <li>Choose either a <strong>free zero-cost replacement jar</strong> dispatched next working day OR a <strong>100% refund</strong> for the affected item.</li>
      </ul>
      <h2>3. Refund Processing Timelines</h2>
      <ul>
        <li><strong>Prepaid UPI / Cards / Netbanking (via Razorpay):</strong> Initiated within 24 hours of approval and credited back to your original payment source within <strong>3–5 business days</strong>.</li>
        <li><strong>Cash on Delivery (COD) Orders:</strong> Refunded via direct IMPS/UPI bank transfer within 2–3 business days after confirming your bank/UPI details safely.</li>
      </ul>
      <h2>4. Wrong Address or Refused COD Shipments</h2>
      <p>Shipping and COD handling charges are non-refundable if a shipment is declined at the doorstep without transit damage. For high-value COD orders, our team confirms delivery availability prior to dispatch.</p>
    `,
  },
  {
    slug: 'privacy',
    title: 'Privacy & Data Protection Policy',
    subtitle:
      'Aligned with India’s Digital Personal Data Protection (DPDP) Act, 2023 — transparent, minimal, and never sold.',
    heroImage: IMG_STORY,
    ogImage: '/api/og/page/privacy.svg',
    isLegalDraft: true,
    seoTitle: 'Privacy Policy (DPDP Act Compliant) | Rana Aachar',
    seoDescription:
      'How Rana Aachar collects, protects, and honours your rights over order, address, and communication preferences.',
    contentHtml: `
      <h2>1. Data Fiduciary &amp; Scope</h2>
      <p>Rana Aachar ("we", "our", "us"), operating from B-42, Heritage Spice Courtyard, C-Scheme, Jaipur 302001, processes personal data strictly in compliance with India’s Digital Personal Data Protection (DPDP) Act, 2023.</p>
      <h2>2. Information We Collect</h2>
      <ul>
        <li><strong>Order &amp; Delivery Records:</strong> Name, phone number, email address, shipping/billing addresses, pincode, and optional GSTIN for B2B invoices.</li>
        <li><strong>Account Security:</strong> Salted and scrypt/bcrypt-hashed passwords, encrypted session tokens, and verification timestamps.</li>
        <li><strong>Consent Preferences:</strong> Double opt-in newsletter consent timestamps, WhatsApp dispatch update opt-in, and cookie preferences.</li>
        <li><strong>Payment Security:</strong> Card numbers, UPI PINs, and bank credentials are handled directly by PCI-DSS Level 1 compliant <strong>Razorpay</strong> servers and never touch Rana Aachar storage.</li>
      </ul>
      <h2>3. How We Use Your Data</h2>
      <p>We use your information solely to fulfil orders, generate GST-compliant tax invoices, share courier tracking notifications, honour returns/breakage claims, and send seasonal pickle batch announcements only when you explicitly subscribe.</p>
      <h2>4. Your Rights &amp; Grievance Officer</h2>
      <p>You may access, update, export, or request deletion of your account data at any time from your Account Dashboard or by writing to our Grievance Officer:</p>
      <p><strong>Grievance Officer:</strong> Rajendra Singh Rana &middot; Email: <strong>namaste@ranaaachar.in</strong> &middot; Phone: <strong>+91 98290 44112</strong>. All DPDP requests are acknowledged within 48 hours and resolved within 14 working days.</p>
    `,
  },
  {
    slug: 'terms',
    title: 'Terms & Conditions of Sale',
    subtitle:
      'Clear terms governing purchases, GST invoicing, seasonal harvest variations, and Rajasthan jurisdiction.',
    heroImage: IMG_HERO,
    ogImage: '/api/og/page/terms.svg',
    isLegalDraft: true,
    seoTitle: 'Terms & Conditions | Rana Aachar',
    seoDescription:
      'Terms of sale for Rana Aachar online storefront, GST compliance, intellectual property, and Jaipur jurisdiction.',
    contentHtml: `
      <h2>1. Acceptance of Terms</h2>
      <p>By accessing ranaaachar.in and placing an order with Rana Aachar, you agree to these Terms &amp; Conditions along with our Shipping, Returns, Cancellation, and Privacy policies.</p>
      <h2>2. Authentic Small-Batch Variations</h2>
      <p>Our pickles are handcrafted from seasonal agricultural produce without artificial colourants or emulsifiers. Subtle seasonal variations in fruit hue, oil absorption, or natural tanginess reflect authentic harvest changes and do not affect quality or shelf life.</p>
      <h2>3. Pricing, Taxes &amp; GST Invoices</h2>
      <p>All product prices are listed in Indian Rupees (INR) and are inclusive of applicable GST (12% on pickles/murabba under HSN 2001/2007 and 18% on gift hampers unless otherwise specified). Business buyers may supply a valid 15-character GSTIN during checkout to receive tax-credit-eligible B2B GST invoices.</p>
      <h2>4. Intellectual Property</h2>
      <p>All Rana Aachar brand marks, product photography, kitchen stories, recipes, and packaging designs remain the exclusive intellectual property of Rana Aachar Jaipur.</p>
      <h2>5. Governing Law &amp; Jurisdiction</h2>
      <p>These terms are governed by the laws of India, and any disputes shall be subject to the exclusive jurisdiction of competent courts in Jaipur, Rajasthan.</p>
    `,
  },
  {
    slug: 'cancellation',
    title: 'Order Cancellation Policy',
    subtitle:
      'Hassle-free pre-dispatch cancellations with automated instant Razorpay refund initiation.',
    heroImage: IMG_GIFT,
    ogImage: '/api/og/page/cancellation.svg',
    isLegalDraft: true,
    seoTitle: 'Order Cancellation Policy | Rana Aachar',
    seoDescription:
      'Cancel unshipped orders anytime before dispatch from your Account Dashboard or guest order tracking page.',
    contentHtml: `
      <h2>1. Cancellation Before Dispatch</h2>
      <p>You can cancel any order <strong>free of charge</strong> at any time before it is marked <em>Dispatched / Shipped</em>:</p>
      <ul>
        <li><strong>Logged-in Customers:</strong> Open <strong>Account &rarr; My Orders</strong>, select your order, and click <strong>Cancel Order</strong>.</li>
        <li><strong>Guest Checkout Buyers:</strong> Use our <strong>Track Order</strong> page with your Order Number and email/phone to submit a cancellation request prior to courier handover.</li>
      </ul>
      <h2>2. Orders Already Dispatched</h2>
      <p>Once a shipment has been handed over to Delhivery, BlueDart, or Shiprocket and an AWB tracking ID is generated, the order cannot be intercepted or cancelled mid-transit.</p>
      <h2>3. Instant Refund Initiation</h2>
      <p>For prepaid Razorpay orders cancelled prior to dispatch, our system triggers an automated refund immediately. Funds typically appear in your UPI app, card statement, or bank account within 3–5 business days.</p>
      <h2>4. Custom &amp; Wholesale Batches</h2>
      <p>Bulk orders exceeding 25 kg or custom wedding-favour jars with personalized labels may be cancelled up to 48 hours before scheduled jarring.</p>
    `,
  },
  {
    slug: 'cookies',
    title: 'Cookie & Tracking Preferences Policy',
    subtitle:
      'How strictly necessary cart/session cookies work alongside optional consent-gated storefront analytics.',
    heroImage: IMG_ABOUT_BARNIS,
    ogImage: '/api/og/page/cookies.svg',
    isLegalDraft: true,
    seoTitle: 'Cookie Policy | Rana Aachar',
    seoDescription:
      'Learn about strictly necessary session cookies and optional analytics/marketing consent on Rana Aachar.',
    contentHtml: `
      <h2>1. Strictly Necessary Cookies &amp; Local Storage</h2>
      <p>These cookies and browser tokens are essential for shopping bag persistence, guest checkout security, CSRF protection, and keeping you signed in to your account. They cannot be switched off without disrupting basic site functionality.</p>
      <h2>2. Consent-Gated Analytics &amp; Marketing Tags</h2>
      <p>We load Google Analytics 4 (GA4) and Meta Pixel <strong>only after you click "Accept All"</strong> on our cookie preference banner. Declining optional cookies keeps analytics scripts blocked without affecting browsing or checkout.</p>
      <h2>3. Managing Your Preferences</h2>
      <p>You can change or withdraw your cookie consent at any time from your browser storage settings or by clearing cookies for ranaaachar.in and revisiting the homepage banner.</p>
    `,
  },
];

interface FaqCategorySeedSpec {
  slug: string;
  name: string;
  description: string;
  sortOrder: number;
  items: Array<{ question: string; answer: string }>;
}

const PHASE9_FAQ_CATEGORIES: FaqCategorySeedSpec[] = [
  {
    slug: 'ordering',
    name: 'Ordering & Custom Packs',
    description: 'Placing guest or account orders, coupons, and gift notes.',
    sortOrder: 1,
    items: [
      {
        question: 'Do I need to create an account before placing an order?',
        answer:
          'No. You can check out cleanly as a guest using your email and mobile number, or create a free account afterwards with one click to track orders and save addresses.',
      },
      {
        question: 'How do I apply coupon codes like RANA10 or FESTIVE15?',
        answer:
          'Open your Bag drawer or Cart page and enter the code in the Promo Code box. Valid discount codes update your GST-inclusive breakdown immediately before payment.',
      },
      {
        question: 'Can I add a handwritten gift note and hide prices on the packing slip?',
        answer:
          'Yes! Both the Cart and Checkout screens provide a Gift Options section where you can enter a 240-character greeting message and toggle "Hide prices on packing slip" for gift deliveries.',
      },
      {
        question: 'Can I modify or cancel an order after placing it?',
        answer:
          'Any order that has not yet been packed or dispatched can be cancelled directly from your Account Orders page or the Track Order lookup page with instant refund initiation.',
      },
      {
        question: 'Are seasonal batches available year-round?',
        answer:
          'Core classics such as Rajasthani Kacchi Kairi Mango, Pahadi Garlic, and Oil-Free Nimbu are available year-round. Limited winter batches like Gajar-Gobhi-Shalgam and fresh wild Amla are jarred seasonally.',
      },
    ],
  },
  {
    slug: 'shipping',
    name: 'Shipping & NRI Travel',
    description: 'Dispatch speed, free shipping threshold, and flight-safe seals.',
    sortOrder: 2,
    items: [
      {
        question: 'How much does pan-India shipping cost and when is it free?',
        answer:
          'Standard pan-India shipping is completely free on orders of ₹699 and above. Orders below ₹699 carry a flat ₹60 fee. Express Air delivery is ₹130 across serviceable metro pincodes.',
      },
      {
        question: 'How are glass jars protected against breakage in transit?',
        answer:
          'Every glass jar is sealed with an inner induction foil liner, shrink-sleeved around the cap, cushioned inside double-wall honeycomb sleeves, and boxed in rigid 5-ply kraft cartons.',
      },
      {
        question: 'Are your jars safe to carry on international flights in checked luggage?',
        answer:
          'Yes. Our NRI Travel-Safe Pantry Box and individual 250g/500g jars feature airtight induction seals plus leak-lock zip sleeves specifically tested for long-haul checked baggage.',
      },
      {
        question: 'How long does delivery take from Jaipur?',
        answer:
          'Jaipur and Rajasthan orders arrive within 1–2 working days. Major metros (Delhi NCR, Mumbai, Bengaluru, Pune, Ahmedabad, Hyderabad) take 2–4 working days, while remote zones take 5–7 days.',
      },
    ],
  },
  {
    slug: 'payments',
    name: 'Payments, COD & GST',
    description: 'UPI, Razorpay checkout security, Cash on Delivery limits, and B2B GSTIN.',
    sortOrder: 3,
    items: [
      {
        question: 'Which online payment methods do you accept?',
        answer:
          'We process all online payments securely through Razorpay, supporting GPay/PhonePe/BHIM UPI, RuPay/Visa/Mastercard debit & credit cards, netbanking, and popular mobile wallets.',
      },
      {
        question: 'Is Cash on Delivery (COD) available at my pincode?',
        answer:
          'COD is available on most serviceable Indian pincodes for orders up to ₹5,000, carrying a flat ₹40 courier collection fee. Enter your 6-digit pincode at checkout to verify real-time COD eligibility.',
      },
      {
        question: 'Can I get a GST tax invoice with my company GSTIN?',
        answer:
          'Yes. Enter your 15-character GSTIN during Step 2 of Checkout. Your downloadable PDF tax invoice automatically calculates CGST/SGST (intra-Rajasthan) or IGST (inter-state) with HSN codes.',
      },
      {
        question: 'Is my payment card or UPI detail stored on Rana Aachar?',
        answer:
          'Never. Payment credentials are handled exclusively on PCI-DSS Level 1 encrypted Razorpay gateways; Rana Aachar only receives a verified payment reference ID.',
      },
    ],
  },
  {
    slug: 'shelf-life-storage',
    name: 'Shelf Life & Storage',
    description: 'Preservative-free care, spoon hygiene, and oil-layer tips.',
    sortOrder: 4,
    items: [
      {
        question: 'Do Rana Aachar pickles contain artificial preservatives or vinegar?',
        answer:
          'Zero synthetic preservatives, zero sodium benzoate, and zero acetic acid. Shelf stability comes purely from sun-curing, whole sea/rock salt, roasted spices, and cold-pressed mustard oil.',
      },
      {
        question: 'What is the shelf life of unopened and opened jars?',
        answer:
          'Oil-cured pickles (Mango, Bharwa Lal Mirch, Garlic) keep for 12–18 months at cool room temperature. Zero-oil Nimbu and Murabba last 12–16 months; winter mixed vegetable batches are best within 6–9 months.',
      },
      {
        question: 'Do I need to refrigerate the pickle after opening?',
        answer:
          'Oil-cured jars do not require refrigeration—keep them in a cool, dry cupboard away from steam and ensure a clean, completely dry spoon is used every time. Refrigeration is optional for summer winter-veg batches.',
      },
      {
        question: 'Are your pickles suitable for Jain or zero-oil diets?',
        answer:
          'Yes! Look for our "Jain Friendly" and "Zero-Oil" badges—including Oil-Free Nimbu Khatta-Meetha, Jain Zero-Oil Nimbu & Raw Mango Duo, and Pratapgarh Amla Murabba, made in a dedicated Sattvic kitchen zone.',
      },
    ],
  },
  {
    slug: 'returns',
    name: 'Returns & Breakage',
    description: '48-hour damaged jar guarantee and refund timelines.',
    sortOrder: 5,
    items: [
      {
        question: 'What happens if a glass jar arrives cracked or leaked?',
        answer:
          'Share two unboxing photos within 48 hours of delivery via Account Orders, WhatsApp (+91 98290 44112), or email (namaste@ranaaachar.in). We immediately dispatch a free replacement jar or issue a 100% refund.',
      },
      {
        question: 'Can I return an opened pickle jar if I dislike the spice level?',
        answer:
          'As perishable artisanal food products, opened jars cannot be returned for hygiene reasons. If you are unsure about heat levels, check our 1–5 chilli spice meter on each product page or start with a 250g tasting jar.',
      },
      {
        question: 'How long do Razorpay refunds take to reflect?',
        answer:
          'Approved refunds are triggered within 24 hours and credited back to your original UPI ID, card, or bank account in 3–5 business days.',
      },
      {
        question: 'What if I received the wrong jar weight or missing item?',
        answer:
          'Report the discrepancy within 48 hours with a photo of the invoice slip and received jars; our Jaipur dispatch team ships the missing item on priority at zero cost.',
      },
    ],
  },
  {
    slug: 'wholesale',
    name: 'Wholesale & Gifting',
    description: 'Bulk tins, wedding favours, HoReCa supply, and corporate hampers.',
    sortOrder: 6,
    items: [
      {
        question: 'What is the minimum order quantity (MOQ) for wholesale supply?',
        answer:
          'Retail gourmet stores, cafes, and hotel kitchens can start with a wholesale trial order of 10 kg (mixed across jar sizes or foodservice 5 kg bulk food-grade tubs).',
      },
      {
        question: 'Do you customize corporate Diwali hampers and wedding favours?',
        answer:
          'Yes! We print custom brass-foiled ribbon tags, wedding monogram cards, and company logos on keepsake cotton boxes starting from 20 gift sets.',
      },
      {
        question: 'Do wholesale buyers receive GST credit invoices and FSSAI lab certificates?',
        answer:
          'Every B2B order includes full HSN-wise GST tax invoices plus batch-level FSSAI quality and shelf-life declarations for retail compliance.',
      },
      {
        question: 'How quickly do you quote custom bulk enquiries?',
        answer:
          'Submit the Wholesale Enquiry form on /wholesale with your city, GSTIN, and estimated quantity; our founder’s B2B desk responds with slab pricing within 1 business day.',
      },
    ],
  },
];

interface BlogSeedSpec {
  slug: string;
  title: string;
  excerpt: string;
  content: string;
  category: string;
  author: string;
  readTime: string;
  coverImage: string;
  ogImage: string;
  isFeatured: boolean;
  tags: string[];
  relatedProductSlugs: string[];
  recipeJson: BlogRecipeData | null;
  seoTitle: string;
  seoDescription: string;
}

const PHASE9_BLOG_CATEGORIES = [
  { name: 'Craft & Heritage', slug: 'craft-heritage', description: 'Sun-curing, ceramic barnis, and Jaipur courtyard rituals.', sortOrder: 1 },
  { name: 'Recipes & Pairings', slug: 'recipes-pairings', description: 'Homestyle recipes and classic Indian meal pairings.', sortOrder: 2 },
  { name: 'NRI Guide', slug: 'nri-guide', description: 'Travel-safe packing and carrying Indian pickles overseas.', sortOrder: 3 },
  { name: 'Wellness', slug: 'wellness', description: 'Traditional gut health, winter immunity, and oil-free jars.', sortOrder: 4 },
];

const PHASE9_BLOG_TAGS = [
  { name: 'Sun-Cured', slug: 'sun-cured' },
  { name: 'Mango', slug: 'mango' },
  { name: 'Winter Pickles', slug: 'winter-pickles' },
  { name: 'Mustard Oil', slug: 'mustard-oil' },
  { name: 'NRI Packing', slug: 'nri-packing' },
  { name: 'Recipes', slug: 'recipes' },
  { name: 'Oil-Free', slug: 'oil-free' },
  { name: 'Spices', slug: 'spices' },
];

const PHASE9_BLOG_POSTS: BlogSeedSpec[] = [
  {
    slug: 'why-sun-curing-beats-industrial-vinegar',
    title: 'Why Sun-Curing in Ceramic Barnis Beats Industrial Vinegar',
    excerpt:
      'Inside our 21-day Jaipur courtyard fermentation ritual and why stoneware jars preserve heirloom aroma and probiotic depth.',
    category: 'Craft & Heritage',
    author: 'Savitri Devi Rana',
    readTime: '5 min read',
    coverImage: IMG_STORY,
    ogImage: '/api/og/blog/why-sun-curing-beats-industrial-vinegar.svg',
    isFeatured: true,
    tags: ['sun-cured', 'mango', 'mustard-oil'],
    relatedProductSlugs: ['rajasthani-kacchi-kairi-aam-achar', 'hing-wala-mango-pickle'],
    recipeJson: null,
    seoTitle: 'Why Sun-Curing in Ceramic Barnis Beats Vinegar | Rana Aachar',
    seoDescription:
      'Learn how 21-day solar curing in ceramic stoneware jars builds deep authentic tanginess without vinegar or chemical preservatives.',
    content: `
      <h2>The Shortcut Factories Don’t Talk About</h2>
      <p>Pick up most commercial supermarket pickle jars and turn to the ingredient panel. Almost immediately you will spot glacial acetic acid (synthetic vinegar) and Class II preservatives like sodium benzoate (E211). Industrial brands use chemical souring to ship jars in 48 hours—skipping sunlight entirely.</p>
      <h2>How 21 Days of Jaipur Sun Transform Raw Kairi</h2>
      <p>On our C-Scheme rooftop terrace, raw Ramkela mangoes are first quartered with clean hand-cutters so the fibrous seed hull keeps every slice firm. We toss them with unrefined sea salt and golden turmeric, then spread the harvest across breathable cotton sheets to draw excess moisture naturally.</p>
      <h3>Glazed Stoneware Barnis vs Plastic Drums</h3>
      <ul>
        <li><strong>Even Thermal Mass:</strong> Thick ceramic walls gently warm under afternoon sun and cool slowly overnight, nurturing beneficial lactic flora.</li>
        <li><strong>Non-Reactive Surface:</strong> Unlike metal or cheap plastic drums, vitrified stoneware never leaches micro-odours into acidic mustard oil marinades.</li>
        <li><strong>Muslin Breathing Caps:</strong> Tied tightly with white cotton malmal, jars breathe clean warm air while keeping dust completely out.</li>
      </ul>
      <blockquote><p>“A real aachar must smell first of sun-warmed spices, never sharp laboratory acid.” — Savitri Devi Rana, Founder</p></blockquote>
      <h2>Tasting the Difference on Your Plate</h2>
      <p>When you spoon Rana Aachar onto a hot dal-chawal bowl or flaky paratha, notice how the mango peel stays crisp-tender while cold-pressed Alwar mustard oil melts effortlessly into warm spices without stinging your throat.</p>
    `,
  },
  {
    slug: 'homemade-winter-gajar-gobhi-shalgam-recipe',
    title: 'How to Make Instant Punjabi Winter Gajar-Gobhi-Shalgam Achar at Home',
    excerpt:
      'Master the crisp-sweet-tangy crunch of winter carrots, cauliflower florets, and turnip wedges cured in jaggery and brown rai.',
    category: 'Recipes & Pairings',
    author: 'Chef Raghavendra Singh',
    readTime: '6 min read',
    coverImage: IMG_WINTER_PICKLES,
    ogImage: '/api/og/blog/homemade-winter-gajar-gobhi-shalgam-recipe.svg',
    isFeatured: true,
    tags: ['winter-pickles', 'recipes', 'spices'],
    relatedProductSlugs: ['punjabi-gajar-gobhi-shalgam', 'hari-mirch-rai-achar'],
    seoTitle: 'Winter Gajar Gobhi Shalgam Pickle Recipe | Rana Aachar Journal',
    seoDescription:
      'Step-by-step winter Punjabi sweet-and-sour carrot, cauliflower, and turnip pickle recipe with brown mustard seeds and jaggery.',
    recipeJson: {
      prepTime: 'PT35M',
      cookTime: 'PT25M',
      totalTime: 'PT24H',
      recipeYield: '2 medium jars (approx. 900g)',
      recipeCategory: 'Indian Pickle / Condiment',
      recipeCuisine: 'North Indian / Punjabi',
      ingredients: [
        '400g red winter carrots (Gajar), peeled and cut into finger batons',
        '300g firm cauliflower (Gobhi) florets, separated into bite-sized pieces',
        '200g pink turnips (Shalgam), peeled and cubed',
        '3 tbsp freshly crushed yellow & brown mustard seeds (Rai-Sarson)',
        '120ml cold-pressed kacchi ghani mustard oil',
        '80g crushed organic desi jaggery (Gud) & 3 tbsp natural sugarcane sirka',
        '1.5 tbsp Kashmiri red chilli powder, 1 tsp turmeric, 1/2 tsp hing, 2 tbsp rock salt',
        '2 tbsp ginger juliennes and 10 garlic cloves lightly bruised',
      ],
      instructions: [
        'Blanch the cut carrots, cauliflower, and turnips in boiling salted water for exactly 90 seconds, then drain thoroughly.',
        'Spread the vegetables in a single layer on a clean cotton cloth under midday sun for 4–5 hours until surface moisture evaporates completely.',
        'Heat kacchi ghani mustard oil in a heavy kadai to light smoking point, switch off the flame, and allow it to cool until lukewarm.',
        'Bloom crushed ginger, garlic, and hing in warm oil; stir in turmeric, chilli powder, crushed brown rai, and salt.',
        'Gently fold melted jaggery and sugarcane sirka into the spice oil, then toss in the sun-dried vegetables until evenly coated.',
        'Pack into sterilized glass jars and rest in bright sunlight for 2 days, shaking gently each morning until the tangy rai aroma develops.',
      ],
    },
    content: `
      <h2>Capturing Winter’s Sweetest Harvest in a Jar</h2>
      <p>Every December across North India, market carts overflow with ruby-red winter carrots, ivory cauliflower heads, and blush-pink turnips. Punjabi households have turned this trio into <em>Khatta-Meetha Gajar-Gobhi-Shalgam</em>—an addictive condiment that pairs magically with stuffed mooli parathas and rajma chawal.</p>
      <h2>The Secret to Zero-Sogginess Crunch</h2>
      <p>Water is the enemy of homemade pickles. Even after a rapid 90-second blanch, drying the vegetables thoroughly on cotton cloth under winter sun ensures the mustard-jaggery glaze clings cleanly without fermenting prematurely.</p>
      <h3>Choosing Between Natural Sugarcane Sirka &amp; Sun Curing</h3>
      <p>While our long-storage summer mango batches cure strictly in salt and oil, winter mixed vegetable pickles benefit from traditional sugarcane vinegar brewed gently with crushed organic gud to lock in vibrant colour and snappy bite for up to 9 months.</p>
    `,
  },
  {
    slug: 'rajasthani-kacchi-kairi-aam-achar-recipe',
    title: 'Inside Our Kitchen: Traditional Rajasthani Kacchi Kairi Aam Achar Method',
    excerpt:
      'Follow our family blueprint for whole-spice roasting, Ramkela mango prepping, and cold-pressed mustard oil curing.',
    category: 'Recipes & Pairings',
    author: 'Savitri Devi Rana',
    readTime: '7 min read',
    coverImage: IMG_MANGO,
    ogImage: '/api/og/blog/rajasthani-kacchi-kairi-aam-achar-recipe.svg',
    isFeatured: false,
    tags: ['mango', 'sun-cured', 'recipes', 'spices'],
    relatedProductSlugs: ['rajasthani-kacchi-kairi-aam-achar', 'royal-heritage-trio-gift-box'],
    seoTitle: 'Traditional Rajasthani Raw Mango Pickle Recipe | Rana Aachar',
    seoDescription:
      'Authentic Rajasthani Kacchi Kairi Aam Achar recipe with roasted saunf, methi dana, kalonji, and cold-pressed kacchi ghani oil.',
    recipeJson: {
      prepTime: 'PT45M',
      cookTime: 'PT20M',
      totalTime: 'P10D',
      recipeYield: '1 kg glass barni',
      recipeCategory: 'Artisanal Mango Pickle',
      recipeCuisine: 'Rajasthani',
      ingredients: [
        '1 kg crisp Ramkela raw green mangoes, washed, wiped dry, and cut into 2cm cubes with seed shell',
        '60g coarsely crushed Lucknowi saunf (fennel) & 35g roasted methi dana (fenugreek)',
        '40g split yellow mustard (Rai dal) & 15g whole kalonji (nigella)',
        '90g unrefined rock/sea salt & 25g haldi powder',
        '35g Mathania red chilli powder & 1/2 tsp compounded hing',
        '350ml cold-pressed Alwar kacchi ghani mustard oil',
      ],
      instructions: [
        'Toss dry mango pieces with turmeric and 60g salt in a ceramic bowl; cover with muslin and sun-cure for 48 hours, stirring twice daily.',
        'Drain and reserve the natural tangy mango brine; dry mango pieces on cotton cloth for 3 hours until edges crinkle slightly.',
        'Dry-roast fennel and fenugreek separately on low flame just until fragrant, then coarsely crush in a stone mortar (never powder finely).',
        'Smoke kacchi ghani mustard oil gently and cool completely before infusing hing, chilli, spices, and remaining salt.',
        'Pack coated mango pieces tightly into a dry stoneware jar, pressing down cleanly so spices submerge smoothly under fragrant mustard oil.',
      ],
    },
    content: `
      <h2>Why Ramkela Beats Regular Market Mangoes</h2>
      <p>Not every green mango belongs in an heirloom pickle barni. Soft-pulped varieties turn mushy within weeks. True Rajasthani pickle makers wait specifically for fibrous, tart <em>Ramkela</em> kairi harvested just before the inner seed hardens completely.</p>
      <h2>Coarse Stone-Crushed Masala Holds Flavour Better</h2>
      <p>Notice how Rana Aachar never blends masala into dust in high-speed steel mixers, which scorch essential oils. Coarsely cracked fennel seeds, whole kalonji, and split mustard dal burst gently on the tongue even twelve months later.</p>
    `,
  },
  {
    slug: 'five-regional-achar-pairings',
    title: '5 Classic Regional Pairings: From Dal Baati to Stuffed Methi Paratha',
    excerpt:
      'How to match spice levels, texture, and oil bases across North and West Indian comfort meals.',
    category: 'Recipes & Pairings',
    author: 'Chef Raghavendra Singh',
    readTime: '4 min read',
    coverImage: IMG_HERO,
    ogImage: '/api/og/blog/five-regional-achar-pairings.svg',
    isFeatured: false,
    tags: ['mango', 'recipes', 'spices'],
    relatedProductSlugs: ['pahadi-lehsun-garlic-pickle', 'ker-sangri-lasoda-medley', 'oil-free-nimbu-khatta-meetha'],
    recipeJson: null,
    seoTitle: '5 Regional Indian Pickle Food Pairings | Rana Aachar',
    seoDescription:
      'Best Indian pickle pairings for Dal Baati Churma, Moong Dal Khichdi, Stuffed Parathas, and Gujarati Thepla.',
    content: `
      <h2>Balancing Richness, Heat &amp; Tang on Every Thali</h2>
      <p>A spoonful of achar does far more than add chilli heat—it cuts ghee richness, brightens lentils, and wakes up palate fatigue. Here are five time-tested household pairings from across India:</p>
      <h3>1. Dal Baati Churma + Ker Sangri &amp; Kacchi Kairi</h3>
      <p>Crispy baked baatis soaked in desi ghee crave earthy desert crunch and bright mustard-oil acidity.</p>
      <h3>2. Moong Dal Khichdi + Pahadi Lehsun Roasted Garlic</h3>
      <p>Soothing yellow khichdi comes alive when topped with slow-tempered whole garlic cloves and smoky Mathania chilli.</p>
      <h3>3. Crispy Methi Thepla + Sweet Gujarati Chhunda</h3>
      <p>Caramelized grated mango chhunda spiked with roasted jeera and cinnamon balances fenugreek’s gentle bitterness on road trips.</p>
      <h3>4. Evening Khichdi or Upset Stomach + Zero-Oil Nimbu Khatta-Meetha</h3>
      <p>Rock-salt and sun-matured lemon in jaggery acts as a comforting traditional digestive without heavy oil.</p>
      <h3>5. Steamed Jeera Rice &amp; Rajma + Banarasi Bharwa Lal Mirch</h3>
      <p>Crumble half an amchur-stuffed red chilli over hot rajma-chawal for unmistakable Varanasi banquet warmth.</p>
    `,
  },
  {
    slug: 'packing-achar-for-international-flights',
    title: 'Packing Homemade Achar for International Flights Without Leaks',
    excerpt:
      'A practical checklist for NRIs, students, and travellers carrying Indian pantry flavours across borders cleanly.',
    category: 'NRI Guide',
    author: 'Ananya Rana',
    readTime: '4 min read',
    coverImage: IMG_GIFT,
    ogImage: '/api/og/blog/packing-achar-for-international-flights.svg',
    isFeatured: false,
    tags: ['nri-packing', 'oil-free'],
    relatedProductSlugs: ['nri-travel-safe-pantry-box', 'oil-free-nimbu-khatta-meetha'],
    recipeJson: null,
    seoTitle: 'How to Pack Indian Pickles for International Flights | Rana Aachar',
    seoDescription:
      'Essential NRI baggage checklist for flying safely with Indian pickle jars: induction seals, zip-locks, cabin vs checked bag rules.',
    content: `
      <h2>The Secret to Zero Suitcase Spills at 35,000 Feet</h2>
      <p>Air cargo pressure changes cause poorly capped jars to seep mustard oil right through newspaper wraps. Follow our flight-tested NRI packing routine before zipping your suitcase:</p>
      <ul>
        <li><strong>Checked Baggage Only:</strong> Under airport liquid/gel rules (100ml cap), 250g and 500g pickle jars must always ride inside checked luggage rather than cabin backpacks.</li>
        <li><strong>Demand Foil Induction Seals:</strong> Make sure the inner tamper foil seal beneath the lid remains unbroken and double-taped externally.</li>
        <li><strong>Upright Nested Cushioning:</strong> Tuck jars upright inside heavy zip-lock pouches wrapped inside rolled cotton T-shirts near the centre of your hard-shell suitcase.</li>
        <li><strong>Consider Zero-Oil Jars:</strong> Oil-Free Nimbu Khatta-Meetha and Mango Chhunda carry negligible free liquid while staying delightfully fragrant for 16 months abroad.</li>
      </ul>
      <h2>Pre-Packed NRI Travel-Safe Boxes</h2>
      <p>Need stress-free gifting? Our NRI Travel-Safe Pantry Box arrives factory-sealed in reinforced leak pouches and cushioned sleeves ready to drop straight into checked baggage.</p>
    `,
  },
  {
    slug: 'winter-immunity-amla-murabba',
    title: 'The Winter Immunity Ritual: Pratapgarh Amla & Saffron Murabba',
    excerpt:
      'Why Ayurvedic households keep a jar of spiced wild gooseberries on the morning table year-round.',
    category: 'Wellness',
    author: 'Dr. Madhuri Kulkarni',
    readTime: '5 min read',
    coverImage: IMG_NIMBU_AMLA,
    ogImage: '/api/og/blog/winter-immunity-amla-murabba.svg',
    isFeatured: false,
    tags: ['oil-free', 'winter-pickles'],
    relatedProductSlugs: ['kesar-badam-amla-murabba', 'pratapgarh-spiced-amla-achar'],
    recipeJson: null,
    seoTitle: 'Benefits of Pratapgarh Amla Murabba & Oil-Free Pickles | Rana Aachar',
    seoDescription:
      'Explore Vitamin C-rich Pratapgarh gooseberry murabba, rock salt digestive pickles, and traditional Ayurvedic pantry wisdom.',
    content: `
      <h2>Pratapgarh’s Golden Gooseberry Harvest</h2>
      <p>Winter mornings in Indian kitchens traditionally begin with one whole honeyed amla before tea. Sourced directly from Pratapgarh’s mineral-rich orchards, large wild Chakaiya amlas pack dense polyphenols and natural Vitamin C that survive gentle slow-simmering.</p>
      <h3>Mishri Syrup vs Refined Sugar</h3>
      <p>We simmer our pricked amlas in crystalline rock-sugar mishri infused with Pampore saffron strands, green cardamom, and slivered almonds—never bleached factory syrup.</p>
      <h2>Who Should Choose Zero-Oil Digestive Pickles?</h2>
      <p>For seniors, heart-conscious eaters, and children, our zero-oil Nimbu Khatta-Meetha and Pratapgarh Spiced Amla offer rich culinary joy without extra cooking fats.</p>
    `,
  },
  {
    slug: 'kacchi-ghani-mustard-oil-vs-refined-oil',
    title: 'Kacchi Ghani Mustard Oil vs Refined Oil: The Secret Behind Real Pickle Aroma',
    excerpt:
      'Why cold-pressed Alwar mustard oil acts as a natural botanical preservative while elevating roasted fennel and hing.',
    category: 'Craft & Heritage',
    author: 'Rajendra Singh Rana',
    readTime: '5 min read',
    coverImage: IMG_SPICE_GRIND,
    ogImage: '/api/og/blog/kacchi-ghani-mustard-oil-vs-refined-oil.svg',
    isFeatured: false,
    tags: ['mustard-oil', 'spices', 'sun-cured'],
    relatedProductSlugs: ['banarasi-bharwa-lal-mirch', 'kathal-raw-jackfruit-achar'],
    recipeJson: null,
    seoTitle: 'Why Cold-Pressed Kacchi Ghani Mustard Oil Defines Great Achar | Rana Aachar',
    seoDescription:
      'How cold-pressed mustard oil naturally inhibits spoilage, locks spice aromatics, and why we never substitute cheap refined oils.',
    content: `
      <h2>Why Refined Oils Never Built Great Pickles</h2>
      <p>Solvent-extracted refined oils (soybean, palmolein, or cottonseed) are chemically deodorized and stripped of natural antioxidants. Pickles made in neutral refined oils lose aromatic depth quickly and depend heavily on chemical stabilizers.</p>
      <h2>The Physics of Alwar Kacchi Ghani Mustard Oil</h2>
      <ul>
        <li><strong>Natural Allyl Isothiocyanate:</strong> Responsible for mustard oil’s signature warm zing, it naturally discourages yeast and mould growth across months.</li>
        <li><strong>Low-Heat Wooden Kolhu Pressing:</strong> Preserves golden amber colour, essential fatty acids, and nutty richness without smoky rancidity.</li>
        <li><strong>Gentle Smoking Technique:</strong> Heating kacchi ghani briefly to its soft wisp point rounds off raw sharp edges before spices bloom inside lukewarm oil.</li>
      </ul>
    `,
  },
  {
    slug: 'festive-gift-hampers-guide',
    title: 'Beyond Mithai: Curating Artisanal Pickle Hampers for Diwali & Weddings',
    excerpt:
      'Why households and corporate teams are trading short-lived sweet boxes for keepsake ceramic-inspired pickle assortments.',
    category: 'Craft & Heritage',
    author: 'Ananya Rana',
    readTime: '4 min read',
    coverImage: IMG_GIFT,
    ogImage: '/api/og/blog/festive-gift-hampers-guide.svg',
    isFeatured: false,
    tags: ['spices', 'nri-packing'],
    relatedProductSlugs: ['royal-heritage-trio-gift-box', 'grand-festive-family-box'],
    recipeJson: null,
    seoTitle: 'Festive & Corporate Artisanal Pickle Gift Hampers Guide | Rana Aachar',
    seoDescription:
      'Thoughtful Indian festive gifting ideas featuring long-shelf-life sun-cured pickle trios, brass spoons, and custom wedding tags.',
    content: `
      <h2>A Gift That Stays on the Dining Table for Months</h2>
      <p>Every Diwali and wedding season brings an avalanche of milk sweets that expire within five days. Artisanal sun-cured pickle gift boxes—paired with handcrafted brass pickle spoons and cotton gift wraps—turn a seasonal gesture into months of warm family meals.</p>
      <h3>Selecting the Ideal Assortment</h3>
      <p>Balance flavour profiles so every member of the recipient household finds a favourite: pair tangy <strong>Kacchi Kairi Mango</strong> with savoury <strong>Banarasi Bharwa Lal Mirch</strong> and zero-oil digestive <strong>Nimbu Khatta-Meetha</strong>.</p>
      <h2>Corporate &amp; Bulk Customization</h2>
      <p>Need 20+ sets with brass-foiled ribbons or GST tax invoices? Visit our Wholesale &amp; Gifting desk for tiered festive pricing and pan-India multi-address dispatch.</p>
    `,
  },
];

const PHASE9_REDIRECTS = [
  { sourcePath: '/about-us', destinationPath: '/about', statusCode: 301, active: true, note: 'Legacy About URL' },
  { sourcePath: '/shop/mango', destinationPath: '/shop?category=mango-pickles', statusCode: 301, active: true, note: 'Short Mango URL' },
  { sourcePath: '/terms-of-service', destinationPath: '/policies/terms', statusCode: 301, active: true, note: 'Legacy Terms URL' },
  { sourcePath: '/privacy-policy', destinationPath: '/policies/privacy', statusCode: 301, active: true, note: 'Legacy Privacy URL' },
  { sourcePath: '/shipping-policy', destinationPath: '/policies/shipping', statusCode: 301, active: true, note: 'Legacy Shipping URL' },
];

export async function runPhase9SeedEnhancements(): Promise<void> {
  // 1. Ensure store settings contain maintenanceMode flag safely
  const [storeRow] = await db.select().from(settings).where(eq(settings.key, 'store'));
  if (storeRow) {
    const val = (storeRow.value ?? {}) as Record<string, unknown>;
    if (typeof val.maintenanceMode !== 'boolean') {
      await db
        .update(settings)
        .set({
          value: { ...val, maintenanceMode: false },
          updatedAt: new Date(),
        })
        .where(eq(settings.key, 'store'));
    }
  }

  // 2. Static Pages — insert missing pages & enrich untouched v1 pages without overwriting admin edits
  for (const pageSpec of PHASE9_STATIC_PAGES) {
    const [existing] = await db
      .select()
      .from(staticPages)
      .where(eq(staticPages.slug, pageSpec.slug));

    if (!existing) {
      await db.insert(staticPages).values({
        slug: pageSpec.slug,
        title: pageSpec.title,
        subtitle: pageSpec.subtitle,
        contentHtml: pageSpec.contentHtml.trim(),
        heroImage: pageSpec.heroImage,
        ogImage: pageSpec.ogImage,
        isLegalDraft: pageSpec.isLegalDraft,
        lastReviewedAt: REVIEWED_DATE,
        faqItems: [],
        seoTitle: pageSpec.seoTitle,
        seoDescription: pageSpec.seoDescription,
        updatedBy: 'Rajendra Singh Rana',
        version: 1,
      });
    } else if (
      (existing.version === 1 && !existing.subtitle) ||
      /about_kitchen_barnis_1796626912912|blog_spices_grinding_1796205212576|blog_winter_pickles_1796626914346/.test(
        existing.heroImage || ''
      )
    ) {
      await db
        .update(staticPages)
        .set({
          title: pageSpec.title,
          subtitle: pageSpec.subtitle,
          contentHtml: pageSpec.contentHtml.trim(),
          heroImage: pageSpec.heroImage,
          ogImage: pageSpec.ogImage,
          isLegalDraft: pageSpec.isLegalDraft,
          lastReviewedAt: existing.lastReviewedAt || REVIEWED_DATE,
          seoTitle: pageSpec.seoTitle,
          seoDescription: pageSpec.seoDescription,
        })
        .where(eq(staticPages.slug, pageSpec.slug));
    }
  }

  // 3. FAQ Categories & 26+ FAQ Items
  const existingFaqCats = await db.select().from(faqCategories);
  const existingCatMap = new Map(existingFaqCats.map((c) => [c.slug, c]));

  for (const catSpec of PHASE9_FAQ_CATEGORIES) {
    let catRow = existingCatMap.get(catSpec.slug);
    if (!catRow) {
      const [insertedCat] = await db
        .insert(faqCategories)
        .values({
          slug: catSpec.slug,
          name: catSpec.name,
          description: catSpec.description,
          sortOrder: catSpec.sortOrder,
        })
        .onConflictDoNothing()
        .returning();
      catRow = insertedCat;
      if (!catRow) {
        const [refetched] = await db
          .select()
          .from(faqCategories)
          .where(eq(faqCategories.slug, catSpec.slug));
        catRow = refetched;
      }
    }

    if (!catRow) continue;
    const existingForCat = await db
      .select({ question: faqItems.question })
      .from(faqItems)
      .where(eq(faqItems.categoryId, catRow.id));
    const existingQuestions = new Set(existingForCat.map((f) => f.question.trim().toLowerCase()));

    for (let idx = 0; idx < catSpec.items.length; idx++) {
      const item = catSpec.items[idx];
      if (!existingQuestions.has(item.question.trim().toLowerCase())) {
        await db.insert(faqItems).values({
          categoryId: catRow.id,
          categorySlug: catRow.slug,
          question: item.question,
          answer: item.answer,
          sortOrder: idx + 1,
          active: true,
        });
      }
    }
  }

  // 4. Blog Categories & Tags
  for (const cat of PHASE9_BLOG_CATEGORIES) {
    await db.insert(blogCategories).values(cat).onConflictDoNothing();
  }
  for (const tag of PHASE9_BLOG_TAGS) {
    await db.insert(blogTags).values(tag).onConflictDoNothing();
  }

  // 5. Blog Posts (8 total, rich HTML headings, featured, tags, relatedProductSlugs, Recipe schema)
  for (const postSpec of PHASE9_BLOG_POSTS) {
    const [existingPost] = await db
      .select()
      .from(blogPosts)
      .where(eq(blogPosts.slug, postSpec.slug));

    if (!existingPost) {
      await db.insert(blogPosts).values({
        title: postSpec.title,
        slug: postSpec.slug,
        excerpt: postSpec.excerpt,
        content: postSpec.content.trim(),
        coverImage: postSpec.coverImage,
        ogImage: postSpec.ogImage,
        category: postSpec.category,
        author: postSpec.author,
        readTime: postSpec.readTime,
        tags: postSpec.tags,
        relatedProductSlugs: postSpec.relatedProductSlugs,
        isFeatured: postSpec.isFeatured,
        recipeJson: postSpec.recipeJson,
        seoTitle: postSpec.seoTitle,
        seoDescription: postSpec.seoDescription,
        status: 'published',
        published: true,
      });
    } else if (
      !existingPost.content.includes('<h2>') ||
      /blog_winter_pickles_1796626914346|blog_spices_grinding_1796205212576|about_kitchen_barnis_1796626912912/.test(
        existingPost.coverImage || ''
      )
    ) {
      // Upgrade plain-text Phase 1-8 seeded post or heal missing asset paths without erasing valid admin edits
      await db
        .update(blogPosts)
        .set({
          excerpt: postSpec.excerpt,
          content: postSpec.content.trim(),
          coverImage: postSpec.coverImage,
          ogImage: postSpec.ogImage,
          tags: postSpec.tags,
          relatedProductSlugs: postSpec.relatedProductSlugs,
          isFeatured: postSpec.isFeatured,
          recipeJson: postSpec.recipeJson,
          seoTitle: postSpec.seoTitle,
          seoDescription: postSpec.seoDescription,
          updatedAt: new Date(),
        })
        .where(eq(blogPosts.id, existingPost.id));
    }
  }

  // 6. Initial 301 Redirects
  const existingRedirectsCount = await db.select({ value: count() }).from(redirects);
  if (Number(existingRedirectsCount[0]?.value ?? 0) === 0) {
    for (const r of PHASE9_REDIRECTS) {
      await db.insert(redirects).values(r).onConflictDoNothing();
    }
  } else {
    for (const r of PHASE9_REDIRECTS) {
      await db.insert(redirects).values(r).onConflictDoNothing();
    }
  }
}
