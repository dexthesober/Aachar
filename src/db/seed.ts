import crypto from 'node:crypto';
import { and, count, eq } from 'drizzle-orm';
import { db } from './index.ts';
import {
  addresses,
  banners,
  blogPosts,
  cartItems,
  carts,
  categories,
  coupons,
  invoiceSequences,
  orderItems,
  orderStatusHistory,
  orders,
  payments,
  products,
  productVariants,
  reviews,
  settings,
  shippingRates,
  users,
  wishlists,
} from './schema.ts';

import { hashPassword } from '../lib/auth/password.ts';
import { DEFAULT_HOME_SECTIONS, DEFAULT_HOME_STATS } from '../lib/home-config.ts';
import { runPhase8SeedEnhancements } from './seed-phase8.ts';
import { runPhase9SeedEnhancements } from './seed-phase9.ts';

const IMG_HERO = '/src/assets/images/hero_rana_aachar_1796205206534.jpg';
const IMG_MANGO = '/src/assets/images/product_mango_achar_1796205207440.jpg';
const IMG_GARLIC_CHILLI = '/src/assets/images/product_garlic_chilli_1796205208067.jpg';
const IMG_NIMBU_AMLA = '/src/assets/images/product_nimbu_amla_1796205208921.jpg';
const IMG_GIFT = '/src/assets/images/product_gift_hamper_1796205208562.jpg';
const IMG_STORY = '/src/assets/images/story_sun_curing_1796205210420.jpg';

let seedPromise: Promise<void> | null = null;

export async function ensureSeeded(): Promise<void> {
  if (!seedPromise) {
    seedPromise = runSeed().catch((err) => {
      seedPromise = null;
      throw err;
    });
  }
  return seedPromise;
}

export async function runSeedCli(force = false): Promise<void> {
  await runSeed(force);
  if (process.env.NODE_ENV !== 'production') {
    console.log('\n[Rana Aachar Dev Seed Accounts]');
    console.log('  SUPER_ADMIN : admin@ranaaachar.in / Admin@Rana2026');
    console.log('  STAFF (Ops) : kitchen.staff@ranaaachar.in / Staff@Rana2026');
    console.log('  STAFF (Disp): dispatch.staff@ranaaachar.in / Dispatch@2026');
    console.log('  CUSTOMER 1  : priya.verma@ranaaachar.in / Customer@123 (3 orders, 3 addresses, 2 reviews)');
    console.log('  CUSTOMER 2  : rohan.sharma@ranaaachar.in / Customer@123 (1 isolated order RA-2026-3001)\n');
  }
}

async function runSeed(forceSync = false): Promise<void> {
  const existingCats = await db.select({ value: count() }).from(categories);
  if (Number(existingCats[0]?.value ?? 0) > 0) {
    await syncStorefrontEnhancements(forceSync);
    return;
  }

  // 1. Store settings
  await db
    .insert(settings)
    .values({
      key: 'store',
      value: {
        brandName: 'Rana Aachar',
        tagline: 'Ghar Jaisa Swaad — Sun-Cured in Jaipur Since 1984',
        fssaiNumber: '12224027000814',
        gstin: '08AABCR4921M1Z5',
        freeShippingThreshold: 699,
        standardShippingFee: 60,
        expressShippingFee: 130,
        codFee: 40,
        codMaxLimit: 5000,
        gstInclusive: true,
        businessState: 'Rajasthan',
        whatsappNumber: '+919829044112',
        supportEmail: 'namaste@ranaaachar.in',
        kitchenAddress: 'B-42, Heritage Spice Courtyard, C-Scheme, Jaipur, Rajasthan 302001',
        announcementText: 'Free pan-India shipping above ₹699 · Fresh summer Kairi batch now jarring',
        announcements: [
          'Free Pan-India Shipping above ₹699 · Use code RANA10 for 10% off',
          'Summer Ramkela Mango & Banarasi Lal Mirch Batches Freshly Sun-Cured',
          'NRI Travel-Safe Leak-Lock Gift Hampers — Ready for Domestic & International Flights',
        ],
        homeSections: DEFAULT_HOME_SECTIONS,
        stats: DEFAULT_HOME_STATS,
      },
    })
    .onConflictDoNothing();

  // 2. Categories (8 categories)
  const categoryData = [
    {
      name: 'Mango Pickles',
      nameHi: 'आम का अचार',
      slug: 'mango-pickles',
      description: 'Hand-cut Rajasthani & Banarasi raw mangoes cured in cold-pressed kacchi ghani mustard oil.',
      image: IMG_MANGO,
      sortOrder: 1,
    },
    {
      name: 'Chilli & Garlic',
      nameHi: 'मिर्च व लहसुन अचार',
      slug: 'chilli-garlic',
      description: 'Stuffed Banarasi red chillies, smoky green chillies, and whole roasted mountain garlic.',
      image: IMG_GARLIC_CHILLI,
      sortOrder: 2,
    },
    {
      name: 'Lemon & Amla',
      nameHi: 'नींबू व आंवला अचार',
      slug: 'lemon-amla',
      description: 'Zero-oil sun-matured kagzi nimbu and seasonal Pratapgarh amla pickles.',
      image: IMG_NIMBU_AMLA,
      sortOrder: 3,
    },
    {
      name: 'Mixed Veg & Carrot',
      nameHi: 'मिक्स व गाजर अचार',
      slug: 'mixed-veg',
      description: 'Winter heirloom gajar-gobhi-shalgam crunch and classic pachranga medleys.',
      image: IMG_HERO,
      sortOrder: 4,
    },
    {
      name: 'Chutneys & Murabba',
      nameHi: 'चटनी व मुरब्बा',
      slug: 'chutneys-murabba',
      description: 'Slow-simmered jaggery chhunda, sweet mango murabba, and spiced amla preserves.',
      image: IMG_NIMBU_AMLA,
      sortOrder: 5,
    },
    {
      name: 'Gift Hampers',
      nameHi: 'उपहार हैम्पर',
      slug: 'gift-hampers',
      description: 'Artisanal cotton-paper boxes with ceramic barni jars & brass tasting spoons.',
      image: IMG_GIFT,
      sortOrder: 6,
    },
    {
      name: 'Rajasthani Specials',
      nameHi: 'राजस्थानी विशेष',
      slug: 'regional-rajasthani',
      description: 'Rare desert ker sangri, lasoda (gunda), and Mathania chilli heirloom recipes.',
      image: IMG_STORY,
      sortOrder: 7,
    },
    {
      name: 'Jain & Oil-Free',
      nameHi: 'जैन व बिना तेल',
      slug: 'jain-specials',
      description: 'Zero-onion, zero-garlic & low-oil homestyle pickles cured purely in sunlight.',
      image: IMG_NIMBU_AMLA,
      sortOrder: 8,
    },
  ];

  const insertedCategories = await db
    .insert(categories)
    .values(categoryData)
    .returning();
  const catBySlug = Object.fromEntries(insertedCategories.map((c) => [c.slug, c.id]));

  // 3. 16 Authentic Products with Variants
  const productSpecs = [
    {
      name: 'Rajasthani Kacchi Kairi Aam Achar',
      nameHi: 'राजस्थानी कच्ची कैरी आम का अचार',
      slug: 'rajasthani-kacchi-kairi-aam-achar',
      categorySlug: 'mango-pickles',
      shortDesc: 'Tangy sun-dried raw Ramkela mangoes cured in kacchi ghani mustard oil & fenugreek.',
      description:
        'Our signature courtyard recipe from Jaipur. Hand-picked Ramkela raw mangoes are washed, wiped dry on cotton dhotis, and cured under the Rajasthan sun in ceramic barnis with stone-ground rai, saunf, kalonji, and cold-pressed yellow mustard oil.',
      ingredients:
        'Raw Mango (68%), Cold-Pressed Mustard Oil (18%), Sea Salt, Fenugreek Seeds, Fennel Seeds, Nigella Seeds, Turmeric, Kashmiri Red Chilli, Asafoetida (Hing).',
      nutritionInfo: {
        servingSize: '15g (1 tbsp)',
        calories: '44 kcal',
        protein: '0.5g',
        carbs: '2.2g',
        fat: '3.6g',
        sodium: '420mg',
      },
      storageTips: 'Always use a clean, dry stainless steel or wooden spoon. Keep the jar tightly sealed in a cool pantry.',
      shelfLife: '14 Months from packaging',
      spiceLevel: 3,
      isOilFree: false,
      isJainFriendly: true,
      isBestseller: true,
      isNewArrival: false,
      isFeatured: true,
      gstRate: 12,
      tags: ['Mango', 'Bestseller', 'Mustard Oil', 'Jain Friendly'],
      images: [IMG_MANGO, IMG_HERO, IMG_STORY],
      ratingAvg: '4.92',
      reviewCount: 184,
      variants: [
        { weightLabel: '250g', sku: 'RA-KAI-250', price: 249, mrp: 299, stock: 42 },
        { weightLabel: '500g', sku: 'RA-KAI-500', price: 449, mrp: 525, stock: 34 },
        { weightLabel: '1kg', sku: 'RA-KAI-1000', price: 829, mrp: 980, stock: 18 },
      ],
    },
    {
      name: 'Banarasi Bharwa Lal Mirch Achar',
      nameHi: 'बनारसी भरवाँ लाल मिर्च अचार',
      slug: 'banarasi-bharwa-lal-mirch',
      categorySlug: 'chilli-garlic',
      shortDesc: 'Plump winter red chillies hand-stuffed with roasted amchur, ajwain, and mustard masala.',
      description:
        'Prepared every January using thick-skinned Banarasi red chillies sourced from Varanasi. Each chilli is de-seeded, sun-wilted for two days, and hand-stuffed with a fragrant blend of dry mango powder, roasted fennel, and black salt.',
      ingredients:
        'Whole Red Chilli (60%), Cold-Pressed Mustard Oil (20%), Dry Mango Powder (Amchur), Yellow Mustard, Fennel, Carom Seeds, Black Salt, Hing.',
      nutritionInfo: {
        servingSize: '15g',
        calories: '48 kcal',
        protein: '0.7g',
        carbs: '2.9g',
        fat: '3.7g',
        sodium: '390mg',
      },
      storageTips: 'Ensure chillies stay submerged under oil; refrigerate if kept past 9 months.',
      shelfLife: '12 Months',
      spiceLevel: 4,
      isOilFree: false,
      isJainFriendly: true,
      isBestseller: true,
      isNewArrival: false,
      isFeatured: true,
      gstRate: 12,
      tags: ['Red Chilli', 'Stuffed', 'Varanasi Recipe', 'Bestseller'],
      images: [IMG_GARLIC_CHILLI, IMG_HERO],
      ratingAvg: '4.88',
      reviewCount: 142,
      variants: [
        { weightLabel: '250g', sku: 'RA-BLM-250', price: 269, mrp: 310, stock: 29 },
        { weightLabel: '500g', sku: 'RA-BLM-500', price: 489, mrp: 560, stock: 22 },
        { weightLabel: '1kg', sku: 'RA-BLM-1000', price: 899, mrp: 1050, stock: 6 },
      ],
    },
    {
      name: 'Pahadi Lehsun Roasted Garlic Pickle',
      nameHi: 'पहाड़ी भुना लहसुन अचार',
      slug: 'pahadi-lehsun-garlic-pickle',
      categorySlug: 'chilli-garlic',
      shortDesc: 'Whole peeled mountain garlic cloves slow-infused in fiery Kashmiri chilli oil & tamarind.',
      description:
        'A cult favourite for dal-rice and stuffed parathas. Single-clove and heirloom garlic bulbs are gently tempered in brass kadhais before curing in tangy tamarind pulp, crushed coriander, and Mathania chilli oil.',
      ingredients:
        'Mountain Garlic Cloves (64%), Cold-Pressed Mustard Oil, Mathania Red Chilli, Tamarind Pulp, Coriander Seeds, Turmeric, Rock Salt.',
      nutritionInfo: {
        servingSize: '15g',
        calories: '46 kcal',
        protein: '0.9g',
        carbs: '3.4g',
        fat: '3.2g',
        sodium: '375mg',
      },
      storageTips: 'Store away from direct stove steam. Always use a dry spoon.',
      shelfLife: '12 Months',
      spiceLevel: 5,
      isOilFree: false,
      isJainFriendly: false,
      isBestseller: true,
      isNewArrival: false,
      isFeatured: true,
      gstRate: 12,
      tags: ['Garlic', 'Extra Hot', 'Mathania Chilli', 'Bestseller'],
      images: [IMG_GARLIC_CHILLI, IMG_MANGO],
      ratingAvg: '4.95',
      reviewCount: 211,
      variants: [
        { weightLabel: '250g', sku: 'RA-LEH-250', price: 279, mrp: 329, stock: 36 },
        { weightLabel: '500g', sku: 'RA-LEH-500', price: 499, mrp: 589, stock: 25 },
        { weightLabel: '1kg', sku: 'RA-LEH-1000', price: 929, mrp: 1100, stock: 11 },
      ],
    },
    {
      name: 'Oil-Free Nimbu Khatta Meetha',
      nameHi: 'बिना तेल नींबू खट्टा-मीठा अचार',
      slug: 'oil-free-nimbu-khatta-meetha',
      categorySlug: 'lemon-amla',
      shortDesc: 'Zero-oil kagzi lemons sun-matured for 30 days with organic jaggery, black pepper & cardamom.',
      description:
        'A light, gut-friendly heirloom favourite made without a single drop of oil. Juicy thin-skinned kagzi lemons are cured in rock salt until tender, then folded into spiced Kolhapuri jaggery syrup and green cardamom.',
      ingredients:
        'Kagzi Lemon (62%), Organic Jaggery (26%), Sendha Namak (Rock Salt), Black Salt, Roasted Cumin, Black Pepper, Green Cardamom, Kashmiri Chilli.',
      nutritionInfo: {
        servingSize: '15g',
        calories: '29 kcal',
        protein: '0.2g',
        carbs: '7.1g',
        fat: '0.0g',
        sodium: '310mg',
      },
      storageTips: 'Zero oil means zero mess—great for tiffins and travel.',
      shelfLife: '18 Months',
      spiceLevel: 1,
      isOilFree: true,
      isJainFriendly: true,
      isBestseller: true,
      isNewArrival: false,
      isFeatured: true,
      gstRate: 12,
      tags: ['Oil-Free', 'Lemon', 'Digestive', 'Jain Friendly'],
      images: [IMG_NIMBU_AMLA, IMG_HERO],
      ratingAvg: '4.89',
      reviewCount: 165,
      variants: [
        { weightLabel: '250g', sku: 'RA-NKM-250', price: 219, mrp: 259, stock: 48 },
        { weightLabel: '500g', sku: 'RA-NKM-500', price: 399, mrp: 469, stock: 31 },
        { weightLabel: '1kg', sku: 'RA-NKM-1000', price: 749, mrp: 880, stock: 14 },
      ],
    },
    {
      name: 'Pratapgarh Spiced Amla Achar',
      nameHi: 'प्रतापगढ़ मसालेदार आंवला अचार',
      slug: 'pratapgarh-spiced-amla-achar',
      categorySlug: 'lemon-amla',
      shortDesc: 'Vitamin-C rich wild gooseberries slow-cured with turmeric, ajwain & mustard oil.',
      description:
        'Hand-harvested winter amlas from Pratapgarh orchards, steamed gently and tossed in freshly pounded turmeric, fenugreek, and cold-pressed mustard oil for daily immunity.',
      ingredients:
        'Whole Indian Gooseberry / Amla (70%), Mustard Oil (16%), Turmeric, Carom Seeds, Fenugreek, Sea Salt, Red Chilli, Hing.',
      nutritionInfo: {
        servingSize: '15g',
        calories: '36 kcal',
        protein: '0.3g',
        carbs: '2.8g',
        fat: '2.7g',
        sodium: '340mg',
      },
      storageTips: 'Store in a cool cupboard; deepens in flavour over months.',
      shelfLife: '12 Months',
      spiceLevel: 2,
      isOilFree: false,
      isJainFriendly: true,
      isBestseller: false,
      isNewArrival: true,
      isFeatured: false,
      gstRate: 12,
      tags: ['Amla', 'Immunity', 'Jain Friendly'],
      images: [IMG_NIMBU_AMLA, IMG_STORY],
      ratingAvg: '4.78',
      reviewCount: 68,
      variants: [
        { weightLabel: '250g', sku: 'RA-AML-250', price: 229, mrp: 270, stock: 33 },
        { weightLabel: '500g', sku: 'RA-AML-500', price: 419, mrp: 489, stock: 24 },
        { weightLabel: '1kg', sku: 'RA-AML-1000', price: 779, mrp: 900, stock: 12 },
      ],
    },
    {
      name: 'Punjabi Gajar Gobhi Shalgam Khatta-Meetha',
      nameHi: 'पंजाबी गाजर गोभी शलगम अचार',
      slug: 'punjabi-gajar-gobhi-shalgam',
      categorySlug: 'mixed-veg',
      shortDesc: 'Crisp winter carrots, cauliflower florets & turnips in sweet-sour jaggery & mustard masala.',
      description:
        'Sun-dried seasonal Delhi red carrots, tight cauliflower florets, and tender turnips tossed in a caramelized jaggery-vinegar glaze with roasted rai and ginger juliennes.',
      ingredients:
        'Carrot, Cauliflower, Turnip (65%), Cane Vinegar, Jaggery, Mustard Oil, Ginger, Rai, Red Chilli, Garam Masala, Salt.',
      nutritionInfo: {
        servingSize: '15g',
        calories: '38 kcal',
        protein: '0.4g',
        carbs: '4.5g',
        fat: '2.1g',
        sodium: '360mg',
      },
      storageTips: 'Best enjoyed within 9 months for maximum crunch.',
      shelfLife: '9 Months',
      spiceLevel: 2,
      isOilFree: false,
      isJainFriendly: false,
      isBestseller: true,
      isNewArrival: true,
      isFeatured: true,
      gstRate: 12,
      tags: ['Mixed Veg', 'Winter Special', 'Crunchy'],
      images: [IMG_HERO, IMG_MANGO],
      ratingAvg: '4.86',
      reviewCount: 97,
      variants: [
        { weightLabel: '250g', sku: 'RA-GGS-250', price: 229, mrp: 269, stock: 28 },
        { weightLabel: '500g', sku: 'RA-GGS-500', price: 419, mrp: 499, stock: 19 },
        { weightLabel: '1kg', sku: 'RA-GGS-1000', price: 789, mrp: 920, stock: 7 },
      ],
    },
    {
      name: 'Kesar Badam Amla Murabba',
      nameHi: 'केसर बादाम आंवला मुरब्बा',
      slug: 'kesar-badam-amla-murabba',
      categorySlug: 'chutneys-murabba',
      shortDesc: 'Whole honey-tender gooseberries steeped in saffron, cardamom & rock-sugar syrup.',
      description:
        'Inspired by Ayurvedic winter rasayanas. Large Pratapgarh amlas are pricked by hand and slow-simmered in mishri syrup infused with Kashmiri saffron strands and green cardamom.',
      ingredients:
        'Whole Amla (55%), Rock Sugar (Mishri) & Cane Sugar Syrup, Kashmiri Saffron, Green Cardamom, Rose Water, Edible Silver Leaf Essence.',
      nutritionInfo: {
        servingSize: '25g (1 piece + syrup)',
        calories: '68 kcal',
        protein: '0.2g',
        carbs: '16.8g',
        fat: '0.0g',
        sodium: '12mg',
      },
      storageTips: 'Eat one amla every morning on an empty stomach for energy.',
      shelfLife: '18 Months',
      spiceLevel: 1,
      isOilFree: true,
      isJainFriendly: true,
      isBestseller: false,
      isNewArrival: false,
      isFeatured: false,
      gstRate: 5,
      tags: ['Murabba', 'Oil-Free', 'Saffron', 'Ayurvedic'],
      images: [IMG_NIMBU_AMLA, IMG_GIFT],
      ratingAvg: '4.91',
      reviewCount: 83,
      variants: [
        { weightLabel: '250g', sku: 'RA-MUR-250', price: 259, mrp: 299, stock: 24 },
        { weightLabel: '500g', sku: 'RA-MUR-500', price: 469, mrp: 549, stock: 18 },
        { weightLabel: '1kg', sku: 'RA-MUR-1000', price: 869, mrp: 999, stock: 10 },
      ],
    },
    {
      name: 'Gujarati Sweet Mango Chhunda',
      nameHi: 'गुजराती मीठा आम छुंदा',
      slug: 'gujarati-sweet-mango-chhunda',
      categorySlug: 'chutneys-murabba',
      shortDesc: 'Sun-cooked shredded Totapuri mango preserve with roasted cumin, clove & cinnamon.',
      description:
        'Grated raw mangoes mixed with organic sugar and cured gently under warm morning sun in glass jars until the syrup reaches a single-thread jammy sheen, finished with roasted jeera and cinnamon.',
      ingredients:
        'Shredded Raw Mango (58%), Cane Sugar (38%), Roasted Cumin, Kashmiri Chilli, Cinnamon, Clove, Rock Salt.',
      nutritionInfo: {
        servingSize: '15g',
        calories: '41 kcal',
        protein: '0.2g',
        carbs: '10.1g',
        fat: '0.0g',
        sodium: '110mg',
      },
      storageTips: 'Kids love it rolled inside warm rotis or theplas.',
      shelfLife: '15 Months',
      spiceLevel: 1,
      isOilFree: true,
      isJainFriendly: true,
      isBestseller: true,
      isNewArrival: false,
      isFeatured: false,
      gstRate: 12,
      tags: ['Chhunda', 'Oil-Free', 'Kid Friendly', 'Jain Friendly'],
      images: [IMG_MANGO, IMG_NIMBU_AMLA],
      ratingAvg: '4.84',
      reviewCount: 74,
      variants: [
        { weightLabel: '250g', sku: 'RA-CHU-250', price: 219, mrp: 249, stock: 38 },
        { weightLabel: '500g', sku: 'RA-CHU-500', price: 399, mrp: 459, stock: 27 },
        { weightLabel: '1kg', sku: 'RA-CHU-1000', price: 739, mrp: 850, stock: 15 },
      ],
    },
    {
      name: 'Hing Wala Mango Pickle (Zero Spice)',
      nameHi: 'हींग वाला आम अचार',
      slug: 'hing-wala-mango-pickle',
      categorySlug: 'mango-pickles',
      shortDesc: 'Classic Hathras hing-perfumed raw mango chunks with mild spices and light mustard oil.',
      description:
        'Crafted for purists who love the unmistakable aroma of pure Kabuli asafoetida (hing) and tender mango chunks without overwhelming heat.',
      ingredients:
        'Raw Mango (72%), Cold-Pressed Mustard Oil, Pure Kabuli Hing, Turmeric, Sea Salt, Mild Red Chilli.',
      nutritionInfo: {
        servingSize: '15g',
        calories: '39 kcal',
        protein: '0.4g',
        carbs: '2.0g',
        fat: '3.2g',
        sodium: '430mg',
      },
      storageTips: 'Close lid immediately after serving to lock in the hing aroma.',
      shelfLife: '14 Months',
      spiceLevel: 2,
      isOilFree: false,
      isJainFriendly: true,
      isBestseller: false,
      isNewArrival: false,
      isFeatured: false,
      gstRate: 12,
      tags: ['Mango', 'Hing', 'Low Spice', 'Jain Friendly'],
      images: [IMG_MANGO, IMG_STORY],
      ratingAvg: '4.81',
      reviewCount: 56,
      variants: [
        { weightLabel: '250g', sku: 'RA-HNG-250', price: 249, mrp: 289, stock: 22 },
        { weightLabel: '500g', sku: 'RA-HNG-500', price: 459, mrp: 520, stock: 16 },
        { weightLabel: '1kg', sku: 'RA-HNG-1000', price: 849, mrp: 960, stock: 9 },
      ],
    },
    {
      name: 'Khatta Meetha Gud-Aam (Jaggery Mango)',
      nameHi: 'खट्टा-मीठा गुड़ आम अचार',
      slug: 'khatta-meetha-gud-aam',
      categorySlug: 'mango-pickles',
      shortDesc: 'Caramelized desi jaggery & fennel raw mango pickle—a heritage UP & Bihar favourite.',
      description:
        'Sun-tanned raw mango wedges slow-glazed in desi organic gur with cracked fennel, nigella, and red chilli flakes. Pairs effortlessly with poori-bhaji and mathri.',
      ingredients:
        'Raw Mango (54%), Organic Jaggery (28%), Mustard Oil, Fennel, Kalonji, Red Chilli, Black Salt, Hing.',
      nutritionInfo: {
        servingSize: '15g',
        calories: '45 kcal',
        protein: '0.3g',
        carbs: '6.9g',
        fat: '1.8g',
        sodium: '280mg',
      },
      storageTips: 'Keep in a dry cool place.',
      shelfLife: '12 Months',
      spiceLevel: 2,
      isOilFree: false,
      isJainFriendly: true,
      isBestseller: false,
      isNewArrival: true,
      isFeatured: false,
      gstRate: 12,
      tags: ['Sweet & Tangy', 'Jaggery', 'Mango'],
      images: [IMG_MANGO, IMG_HERO],
      ratingAvg: '4.79',
      reviewCount: 49,
      variants: [
        { weightLabel: '250g', sku: 'RA-GUD-250', price: 239, mrp: 279, stock: 31 },
        { weightLabel: '500g', sku: 'RA-GUD-500', price: 429, mrp: 499, stock: 20 },
        { weightLabel: '1kg', sku: 'RA-GUD-1000', price: 799, mrp: 920, stock: 11 },
      ],
    },
    {
      name: 'Rajasthani Hari Mirch Rai Ka Achar',
      nameHi: 'राजस्थानी हरी मिर्च राई का अचार',
      slug: 'hari-mirch-rai-achar',
      categorySlug: 'chilli-garlic',
      shortDesc: 'Crunchy slit green chillies pickled in cracked mustard seeds, lemon juice & turmeric.',
      description:
        'Crisp Bhavnagri and medium-heat green chillies tossed with tangy rai kuria, fresh lemon juice, and cold-pressed mustard oil for instant zing with every meal.',
      ingredients:
        'Green Chilli (68%), Cold-Pressed Mustard Oil, Cracked Mustard Seeds (Rai), Lemon Juice, Turmeric, Fennel, Salt.',
      nutritionInfo: {
        servingSize: '15g',
        calories: '34 kcal',
        protein: '0.5g',
        carbs: '1.8g',
        fat: '2.8g',
        sodium: '390mg',
      },
      storageTips: 'Refrigerate after opening to keep the chillies bright green and crunchy.',
      shelfLife: '9 Months',
      spiceLevel: 4,
      isOilFree: false,
      isJainFriendly: true,
      isBestseller: false,
      isNewArrival: false,
      isFeatured: false,
      gstRate: 12,
      tags: ['Green Chilli', 'Tangy', 'Rai'],
      images: [IMG_GARLIC_CHILLI, IMG_HERO],
      ratingAvg: '4.75',
      reviewCount: 62,
      variants: [
        { weightLabel: '250g', sku: 'RA-HMR-250', price: 199, mrp: 239, stock: 44 },
        { weightLabel: '500g', sku: 'RA-HMR-500', price: 369, mrp: 429, stock: 28 },
        { weightLabel: '1kg', sku: 'RA-HMR-1000', price: 689, mrp: 799, stock: 15 },
      ],
    },
    {
      name: 'Kathal (Raw Jackfruit) Masala Achar',
      nameHi: 'कटहल मसाला अचार',
      slug: 'kathal-raw-jackfruit-achar',
      categorySlug: 'mixed-veg',
      shortDesc: 'Meaty young jackfruit pieces slow-cured in robust Bihari panch-phoran & mustard oil.',
      description:
        'Tender green kathal hand-cut, steamed, and sun-dried before marinating in whole panch-phoran spices, amchur, and golden mustard oil for a richly textured bite.',
      ingredients:
        'Tender Jackfruit (65%), Mustard Oil (20%), Amchur, Fennel, Fenugreek, Nigella, Red Chilli, Turmeric, Salt.',
      nutritionInfo: {
        servingSize: '15g',
        calories: '47 kcal',
        protein: '0.6g',
        carbs: '3.1g',
        fat: '3.6g',
        sodium: '380mg',
      },
      storageTips: 'Keep jar sealed in a dry shelf.',
      shelfLife: '12 Months',
      spiceLevel: 3,
      isOilFree: false,
      isJainFriendly: true,
      isBestseller: false,
      isNewArrival: true,
      isFeatured: false,
      gstRate: 12,
      tags: ['Jackfruit', 'Kathal', 'Heirloom'],
      images: [IMG_HERO, IMG_STORY],
      ratingAvg: '4.83',
      reviewCount: 41,
      variants: [
        { weightLabel: '250g', sku: 'RA-KAT-250', price: 259, mrp: 299, stock: 19 },
        { weightLabel: '500g', sku: 'RA-KAT-500', price: 479, mrp: 549, stock: 14 },
        { weightLabel: '1kg', sku: 'RA-KAT-1000', price: 889, mrp: 999, stock: 4 },
      ],
    },
    {
      name: 'Ker Sangri & Lasoda Rajasthani Medley',
      nameHi: 'केर सांगरी व लसोड़ा अचार',
      slug: 'ker-sangri-lasoda-medley',
      categorySlug: 'regional-rajasthani',
      shortDesc: 'Rare desert berries (ker), wild beans (sangri) & gunda pickled in traditional Marwari style.',
      description:
        'A prized Rajasthani delicacy harvested from desert khejri trees, steeped in whey-cured spices and cold-pressed mustard oil.',
      ingredients:
        'Ker Berries, Sangri Beans, Lasoda (62%), Cold-Pressed Mustard Oil, Amchur, Mathania Chilli, Fenugreek, Salt.',
      nutritionInfo: {
        servingSize: '15g',
        calories: '43 kcal',
        protein: '0.8g',
        carbs: '2.9g',
        fat: '3.1g',
        sodium: '405mg',
      },
      storageTips: 'Serve alongside bajra roti or dal baati.',
      shelfLife: '12 Months',
      spiceLevel: 3,
      isOilFree: false,
      isJainFriendly: true,
      isBestseller: false,
      isNewArrival: true,
      isFeatured: false,
      gstRate: 12,
      tags: ['Marwari', 'Rare Harvest', 'Rajasthani'],
      images: [IMG_STORY, IMG_HERO],
      ratingAvg: '4.94',
      reviewCount: 37,
      variants: [
        { weightLabel: '250g', sku: 'RA-KSL-250', price: 299, mrp: 349, stock: 15 },
        { weightLabel: '500g', sku: 'RA-KSL-500', price: 549, mrp: 629, stock: 11 },
        { weightLabel: '1kg', sku: 'RA-KSL-1000', price: 999, mrp: 1150, stock: 5 },
      ],
    },
    {
      name: 'Imli Khajoor Royal Chutney',
      nameHi: 'इमली खजूर शाही चटनी',
      slug: 'imli-khajoor-royal-chutney',
      categorySlug: 'chutneys-murabba',
      shortDesc: 'Velvety seedless tamarind & Arabian date chutney spiced with roasted cumin & dry ginger.',
      description:
        'Slow-reduced in heavy-bottomed steel vessels with zero refined sugar—sweetened purely with pitted Medjool dates and organic jaggery.',
      ingredients:
        'Tamarind Pulp (42%), Pitted Dates (36%), Organic Jaggery, Roasted Cumin, Dry Ginger (Sonth), Black Salt, Melon Seeds.',
      nutritionInfo: {
        servingSize: '15g',
        calories: '38 kcal',
        protein: '0.3g',
        carbs: '9.2g',
        fat: '0.1g',
        sodium: '140mg',
      },
      storageTips: 'Refrigerate after opening.',
      shelfLife: '10 Months',
      spiceLevel: 1,
      isOilFree: true,
      isJainFriendly: true,
      isBestseller: false,
      isNewArrival: false,
      isFeatured: false,
      gstRate: 12,
      tags: ['Chutney', 'Oil-Free', 'Dates', 'No Refined Sugar'],
      images: [IMG_NIMBU_AMLA, IMG_GIFT],
      ratingAvg: '4.82',
      reviewCount: 53,
      variants: [
        { weightLabel: '250g', sku: 'RA-IML-250', price: 229, mrp: 269, stock: 34 },
        { weightLabel: '500g', sku: 'RA-IML-500', price: 409, mrp: 479, stock: 26 },
        { weightLabel: '1kg', sku: 'RA-IML-1000', price: 759, mrp: 890, stock: 12 },
      ],
    },
    {
      name: 'Royal Heritage Trio Gift Box (3 × 200g)',
      nameHi: 'शाही हेरिटेज उपहार बॉक्स',
      slug: 'royal-heritage-trio-gift-box',
      categorySlug: 'gift-hampers',
      shortDesc: 'Three miniature stoneware jars (Mango, Stuffed Red Chilli, Sweet Lemon) + brass tasting spoon.',
      description:
        'Our signature gifting hamper wrapped in hand-flecked cotton paper and jute twine. Includes custom printed family note card, leak-proof travel sealing, and a handcrafted brass tasting spoon.',
      ingredients:
        'Includes 200g Kacchi Kairi Aam Achar, 200g Bharwa Lal Mirch, 200g Oil-Free Nimbu Khatta-Meetha, plus 1 Brass Tasting Spoon.',
      nutritionInfo: {
        servingSize: '15g',
        calories: '40 kcal',
        protein: '0.4g',
        carbs: '4.1g',
        fat: '2.4g',
        sodium: '350mg',
      },
      storageTips: 'Ideal for Diwali, housewarmings, NRI care packages & corporate gifting.',
      shelfLife: '12 Months',
      spiceLevel: 3,
      isOilFree: false,
      isJainFriendly: true,
      isBestseller: true,
      isNewArrival: false,
      isFeatured: true,
      gstRate: 12,
      tags: ['Gift Box', 'Diwali', 'NRI Pack', 'Bestseller'],
      images: [IMG_GIFT, IMG_HERO],
      ratingAvg: '4.96',
      reviewCount: 128,
      variants: [
        { weightLabel: 'Set of 3 (600g)', sku: 'RA-GFT-TRIO', price: 799, mrp: 950, stock: 26 },
        { weightLabel: 'Deluxe Set (1.2kg)', sku: 'RA-GFT-DLX', price: 1499, mrp: 1799, stock: 14 },
      ],
    },
    {
      name: 'NRI Travel-Safe Zero-Leak Pantry Box (4 × 250g)',
      nameHi: 'एनआरआई ट्रैवल-सेफ पैक',
      slug: 'nri-travel-safe-pantry-box',
      categorySlug: 'gift-hampers',
      shortDesc: 'Flight-checked induction-sealed jars (Mango, Garlic, Lemon, Chhunda) built for international luggage.',
      description:
        'Specially engineered for students and families travelling abroad. Double-induction sealed food-grade jars cushioned inside shockproof corrugated sleeves—zero oil leakage guaranteed.',
      ingredients:
        '250g Kacchi Kairi Mango, 250g Pahadi Garlic, 250g Oil-Free Nimbu, 250g Sweet Chhunda.',
      nutritionInfo: {
        servingSize: '15g',
        calories: '41 kcal',
        protein: '0.5g',
        carbs: '4.8g',
        fat: '2.2g',
        sodium: '320mg',
      },
      storageTips: 'Checked-baggage approved leak-proof sealing.',
      shelfLife: '14 Months',
      spiceLevel: 3,
      isOilFree: false,
      isJainFriendly: false,
      isBestseller: true,
      isNewArrival: true,
      isFeatured: true,
      gstRate: 12,
      tags: ['NRI Special', 'Travel Safe', 'Gift Pack'],
      images: [IMG_GIFT, IMG_STORY],
      ratingAvg: '4.93',
      reviewCount: 91,
      variants: [
        { weightLabel: 'Set of 4 (1kg)', sku: 'RA-NRI-4PK', price: 999, mrp: 1199, stock: 21 },
        { weightLabel: 'Family Mega (2kg)', sku: 'RA-NRI-8PK', price: 1899, mrp: 2299, stock: 9 },
      ],
    },
    {
      name: 'Grand Festive Family Pantry Box (5 × 250g)',
      nameHi: 'ग्रैंड फेस्टिव फैमिली बॉक्स',
      slug: 'grand-festive-family-box',
      categorySlug: 'gift-hampers',
      shortDesc: 'Five bestselling heirloom jars in a keepsake cotton box with brass spoon & handwritten greeting card.',
      description:
        'Our flagship family celebration box pairing Raw Mango, Stuffed Red Chilli, Zero-Oil Lemon, Sweet Chhunda, and Punjabi Mixed Veg pickles—curated for weddings, housewarmings, and festive gifting.',
      ingredients:
        '250g each of Kacchi Kairi Mango, Bharwa Lal Mirch, Oil-Free Nimbu, Mango Chhunda, Gajar-Gobhi.',
      nutritionInfo: {
        servingSize: '15g',
        calories: '40 kcal',
        protein: '0.5g',
        carbs: '4.2g',
        fat: '2.3g',
        sodium: '340mg',
      },
      storageTips: 'Includes custom printed greeting card & shockproof sleeves.',
      shelfLife: '12 Months',
      spiceLevel: 3,
      isOilFree: false,
      isJainFriendly: true,
      isBestseller: true,
      isNewArrival: false,
      isFeatured: true,
      gstRate: 12,
      tags: ['Gift Box', 'Family Pack', 'Festive Combo'],
      images: [IMG_GIFT, IMG_MANGO],
      ratingAvg: '4.97',
      reviewCount: 114,
      variants: [
        { weightLabel: 'Set of 5 (1.25kg)', sku: 'RA-GFT-FAM5', price: 1199, mrp: 1499, stock: 18 },
        { weightLabel: 'Royal Set (2.5kg)', sku: 'RA-GFT-FAM10', price: 2249, mrp: 2799, stock: 8 },
      ],
    },
    {
      name: 'Jain Zero-Oil Nimbu & Raw Mango Duo',
      nameHi: 'जैन बिना तेल नींबू व आम अचार',
      slug: 'jain-zero-oil-nimbu-mango',
      categorySlug: 'jain-specials',
      shortDesc: 'Sattvic zero-onion, zero-garlic, oil-free raw mango and kagzi lemon cured in rock salt & hing.',
      description:
        'Prepared in a dedicated Sattvic courtyard section strictly without onion, garlic, or root vegetables. Cured in Himalayan sendha namak, raw mango juice, roasted jeera, and pure hing.',
      ingredients:
        'Kagzi Lemon (42%), Raw Mango (34%), Rock Salt, Organic Jaggery, Roasted Cumin, Pure Hing, Black Pepper.',
      nutritionInfo: {
        servingSize: '15g',
        calories: '24 kcal',
        protein: '0.2g',
        carbs: '5.6g',
        fat: '0.0g',
        sodium: '330mg',
      },
      storageTips: 'Store dry at room temperature; safe for daily fasting & Jain kitchens.',
      shelfLife: '16 Months',
      spiceLevel: 2,
      isOilFree: true,
      isJainFriendly: true,
      isBestseller: false,
      isNewArrival: true,
      isFeatured: false,
      gstRate: 12,
      tags: ['Jain Friendly', 'Oil-Free', 'Sattvic'],
      images: [IMG_NIMBU_AMLA, IMG_MANGO],
      ratingAvg: '4.90',
      reviewCount: 64,
      variants: [
        { weightLabel: '250g', sku: 'RA-JAIN-250', price: 239, mrp: 279, stock: 30 },
        { weightLabel: '500g', sku: 'RA-JAIN-500', price: 429, mrp: 499, stock: 22 },
      ],
    },
  ];

  const insertedProductMap: Record<string, number> = {};
  const insertedVariantMap: Record<string, number> = {};

  for (const spec of productSpecs) {
    const [prod] = await db
      .insert(products)
      .values({
        name: spec.name,
        nameHi: spec.nameHi,
        slug: spec.slug,
        categoryId: catBySlug[spec.categorySlug],
        shortDesc: spec.shortDesc,
        description: spec.description,
        ingredients: spec.ingredients,
        nutritionInfo: spec.nutritionInfo,
        storageTips: spec.storageTips,
        shelfLife: spec.shelfLife,
        spiceLevel: spec.spiceLevel,
        isOilFree: spec.isOilFree,
        isJainFriendly: spec.isJainFriendly,
        isVegetarian: true,
        isBestseller: spec.isBestseller,
        isNewArrival: spec.isNewArrival,
        isFeatured: spec.isFeatured,
        gstRate: spec.gstRate,
        tags: spec.tags,
        images: spec.images,
        seoTitle: `${spec.name} | Buy Homemade Indian Pickle Online — Rana Aachar`,
        seoDescription: spec.shortDesc,
        ratingAvg: spec.ratingAvg,
        reviewCount: spec.reviewCount,
        active: true,
      })
      .returning();

    insertedProductMap[spec.slug] = prod.id;

    for (const v of spec.variants) {
      const [variant] = await db
        .insert(productVariants)
        .values({
          productId: prod.id,
          weightLabel: v.weightLabel,
          sku: v.sku,
          price: v.price,
          mrp: v.mrp,
          stock: v.stock,
          active: true,
        })
        .returning();
      insertedVariantMap[v.sku] = variant.id;
    }
  }

  // 4. Coupons (7 realistic promotions covering %, flat, free_shipping, first-order, category-scoped)
  const mangoCatId = catBySlug['mango-pickles'];
  const chilliCatId = catBySlug['chilli-garlic'];
  await db.insert(coupons).values([
    {
      code: 'RANA10',
      description: '10% off orders above ₹499 (max ₹200)',
      type: 'percentage',
      value: 10,
      minCartValue: 499,
      maxDiscount: 200,
      usageLimit: 1000,
      usedCount: 42,
      perUserLimit: 3,
      firstOrderOnly: false,
      applicableCategoryIds: [],
      applicableProductIds: [],
      excludedProductIds: [],
      isPublic: true,
      active: true,
    },
    {
      code: 'WELCOME10',
      description: '10% off your first Rana Aachar order above ₹399 (max ₹150)',
      type: 'percentage',
      value: 10,
      minCartValue: 399,
      maxDiscount: 150,
      usageLimit: 2000,
      usedCount: 15,
      perUserLimit: 1,
      firstOrderOnly: true,
      applicableCategoryIds: [],
      applicableProductIds: [],
      excludedProductIds: [],
      isPublic: true,
      active: true,
    },
    {
      code: 'FREESHIP',
      description: 'Complimentary Pan-India standard shipping on orders above ₹449',
      type: 'free_shipping',
      value: 0,
      minCartValue: 449,
      maxDiscount: null,
      usageLimit: 1500,
      usedCount: 27,
      perUserLimit: 5,
      firstOrderOnly: false,
      applicableCategoryIds: [],
      applicableProductIds: [],
      excludedProductIds: [],
      isPublic: true,
      active: true,
    },
    {
      code: 'FESTIVE15',
      description: '15% off celebrations & gifting above ₹999 (max ₹350)',
      type: 'percentage',
      value: 15,
      minCartValue: 999,
      maxDiscount: 350,
      usageLimit: 500,
      usedCount: 11,
      perUserLimit: 2,
      firstOrderOnly: false,
      applicableCategoryIds: [],
      applicableProductIds: [],
      excludedProductIds: [],
      isPublic: true,
      active: true,
    },
    {
      code: 'FIRSTJAR',
      description: 'Flat ₹75 off your first pantry jar above ₹399',
      type: 'flat',
      value: 75,
      minCartValue: 399,
      maxDiscount: 75,
      usageLimit: 500,
      usedCount: 19,
      perUserLimit: 1,
      firstOrderOnly: true,
      applicableCategoryIds: [],
      applicableProductIds: [],
      excludedProductIds: [],
      isPublic: true,
      active: true,
    },
    {
      code: 'FESTIVE200',
      description: 'Flat ₹200 off large family & NRI boxes above ₹1,499',
      type: 'flat',
      value: 200,
      minCartValue: 1499,
      maxDiscount: 200,
      usageLimit: 300,
      usedCount: 8,
      perUserLimit: 2,
      firstOrderOnly: false,
      applicableCategoryIds: [],
      applicableProductIds: [],
      excludedProductIds: [],
      isPublic: true,
      active: true,
    },
    {
      code: 'MANGOCHILLI12',
      description: '12% off Mango & Chilli Pickles above ₹499',
      type: 'percentage',
      value: 12,
      minCartValue: 499,
      maxDiscount: 180,
      usageLimit: 400,
      usedCount: 5,
      perUserLimit: 3,
      firstOrderOnly: false,
      applicableCategoryIds: [mangoCatId, chilliCatId].filter(Boolean),
      applicableProductIds: [],
      excludedProductIds: [],
      isPublic: true,
      active: true,
    },
  ]);

  // 5. Verified Reviews
  const firstProdId = insertedProductMap['rajasthani-kacchi-kairi-aam-achar'];
  const garlicProdId = insertedProductMap['pahadi-lehsun-garlic-pickle'];
  const nimbuProdId = insertedProductMap['oil-free-nimbu-khatta-meetha'];
  const giftProdId = insertedProductMap['royal-heritage-trio-gift-box'];

  await db.insert(reviews).values([
    {
      productId: firstProdId,
      authorName: 'Meera Rathore, Jaipur',
      rating: 5,
      title: 'Tastes exactly like my Dadi’s barni',
      comment: 'The kacchi ghani mustard oil aroma hits the moment you open the jar. Zero harsh vinegar tang—just pure sun-cured spices.',
      verifiedPurchase: true,
      status: 'approved',
    },
    {
      productId: firstProdId,
      authorName: 'Siddharth Malhotra, Bengaluru',
      rating: 5,
      title: 'Leak-proof packing and crisp mango pieces',
      comment: 'Ordered the 1kg jar for my parents and they finished half in three weeks with dal-chawal and parathas.',
      verifiedPurchase: true,
      status: 'approved',
    },
    {
      productId: garlicProdId,
      authorName: 'Kavita Deshmukh, Pune',
      rating: 5,
      title: 'Bold, smoky, and whole garlic cloves',
      comment: 'Love that the garlic cloves remain firm yet melt in your mouth. Spicy kick is spot on.',
      verifiedPurchase: true,
      status: 'approved',
    },
    {
      productId: nimbuProdId,
      authorName: 'Rajeshwari Iyer, Chennai',
      rating: 5,
      title: 'Best oil-free lemon pickle for travel',
      comment: 'Packed two jars in my daughter’s luggage to London. No oil leak and amazing sweet-tangy balance.',
      verifiedPurchase: true,
      status: 'approved',
    },
    {
      productId: giftProdId,
      authorName: 'Vikramaditya Joshi, Mumbai',
      rating: 5,
      title: 'Thoughtful Diwali gifting hit',
      comment: 'The cotton paper box and brass spoon looked far more premium than generic dry fruit boxes.',
      verifiedPurchase: true,
      status: 'approved',
    },
    {
      productId: firstProdId,
      authorName: 'Neha Kulkarni, London UK',
      rating: 5,
      title: 'Zero spills in checked baggage to Heathrow',
      comment: 'Carried the NRI Travel-Safe Box inside my suitcase—double induction seal held up cleanly with zero oil scent.',
      verifiedPurchase: true,
      status: 'approved',
    },
    {
      productId: nimbuProdId,
      authorName: 'Harshvardhan Mehta, Ahmedabad',
      rating: 5,
      title: 'Clean Jain oil-free recipe everyone loves',
      comment: 'My grandparents have the Nimbu Khatta-Meetha after every dinner. Authentic cumin and cardamom notes.',
      verifiedPurchase: true,
      status: 'approved',
    },
  ]);

  // 6. Blog Posts
  await db.insert(blogPosts).values([
    {
      title: 'Why Sun-Curing in Ceramic Barnis Beats Industrial Vinegar',
      slug: 'why-sun-curing-beats-industrial-vinegar',
      excerpt: 'Inside our 21-day Jaipur courtyard fermentation ritual and why clay jars preserve heirloom probiotics.',
      content:
        'Commercial pickles rely on acetic acid and sodium benzoate to mimic tanginess overnight. At Rana Aachar, raw Ramkela mangoes rest in glazed stoneware barnis draped in breathable muslin cloth for 21 sunlit days. Natural lacto-fermentation softens the peel while keeping the flesh firm, allowing roasted fenugreek, nigella, and cold-pressed mustard oil to penetrate every fibre naturally.',
      coverImage: IMG_STORY,
      category: 'Craft & Heritage',
      author: 'Savitri Devi Rana',
      readTime: '4 min read',
      published: true,
    },
    {
      title: '5 Classic Regional Pairings: From Dal Baati to Stuffed Methi Paratha',
      slug: 'five-regional-achar-pairings',
      excerpt: 'How to match spice levels and oil bases across North and West Indian comfort meals.',
      content:
        'Pair fiery Pahadi Lehsun pickle with mild moong dal khichdi and ghee. Balance crispy aloo paratha with sweet-tangy Gujarati Chhunda or Oil-Free Nimbu Khatta-Meetha. For Rajasthani dal baati churma, nothing rivals Ker Sangri & Kacchi Kairi.',
      coverImage: IMG_HERO,
      category: 'Recipes & Pairings',
      author: 'Chef Raghavendra Singh',
      readTime: '3 min read',
      published: true,
    },
    {
      title: 'Packing Homemade Achar for International Flights Without Leaks',
      slug: 'packing-achar-for-international-flights',
      excerpt: 'A practical checklist for NRIs and students carrying Indian pantry flavours across borders.',
      content:
        'Always choose double-induction sealed jars, keep oil-heavy pickles upright in zip-sealed pouches inside checked luggage, and check destination customs rules for seeds. Our NRI Travel-Safe Pantry Box arrives pre-cushioned and flight-ready.',
      coverImage: IMG_GIFT,
      category: 'NRI Guide',
      author: 'Ananya Rana',
      readTime: '3 min read',
      published: true,
    },
    {
      title: 'The Winter Immunity Ritual: Pratapgarh Amla & Saffron Murabba',
      slug: 'winter-immunity-amla-murabba',
      excerpt: 'Why Ayurvedic households keep a jar of spiced gooseberries on the morning table.',
      content:
        'Rich in natural Vitamin C and polyphenols, Pratapgarh wild amlas retain potency when slow-simmered in rock-sugar mishri syrup or cured in turmeric and ajwain. One spoon before breakfast supports digestion through changing seasons.',
      coverImage: IMG_NIMBU_AMLA,
      category: 'Wellness',
      author: 'Dr. Madhuri Kulkarni',
      readTime: '5 min read',
      published: true,
    },
  ]);

  // 7. Banners (4 slides)
  await db.insert(banners).values([
    {
      title: 'Sun-Cured in Jaipur. Ghar Jaisa Swaad.',
      subtitle: 'Small-batch Indian pickles handcrafted in cold-pressed mustard oil with zero preservatives.',
      ctaLabel: 'Shop Bestsellers',
      ctaHref: '/shop',
      image: IMG_HERO,
      active: true,
      sortOrder: 1,
    },
    {
      title: 'Festive & NRI Travel-Safe Gift Hampers',
      subtitle: 'Leak-proof double-sealed glass jars wrapped in cotton paper with handcrafted brass spoons.',
      ctaLabel: 'Explore Hampers',
      ctaHref: '/shop?category=gift-hampers',
      image: IMG_GIFT,
      active: true,
      sortOrder: 2,
    },
    {
      title: 'Zero-Oil Digestive Nimbu & Amla',
      subtitle: 'Kagzi lemons and wild Pratapgarh amlas slow-matured in Kolhapuri jaggery and sendha namak.',
      ctaLabel: 'Shop Oil-Free Range',
      ctaHref: '/shop?oilFree=true',
      image: IMG_NIMBU_AMLA,
      active: true,
      sortOrder: 3,
    },
    {
      title: 'Heirloom Ker Sangri & Winter Batches',
      subtitle: 'Rare Rajasthani desert berries, red carrots, and Banarasi chillies jarred weekly from fresh mandis.',
      ctaLabel: 'Discover Regional Specials',
      ctaHref: '/shop?category=regional-rajasthani',
      image: IMG_STORY,
      active: true,
      sortOrder: 4,
    },
  ]);

  // 8. Shipping Pincode Prefixes
  await db.insert(shippingRates).values([
    { pincodePrefix: '302', regionName: 'Jaipur Metro', city: 'Jaipur', state: 'Rajasthan', deliveryDays: 2, serviceable: true, codAvailable: true, standardRate: 40, expressRate: 90 },
    { pincodePrefix: '313', regionName: 'Udaipur', city: 'Udaipur', state: 'Rajasthan', deliveryDays: 3, serviceable: true, codAvailable: true, standardRate: 50, expressRate: 110 },
    { pincodePrefix: '110', regionName: 'Delhi NCR', city: 'New Delhi', state: 'Delhi', deliveryDays: 3, serviceable: true, codAvailable: true, standardRate: 50, expressRate: 110 },
    { pincodePrefix: '122', regionName: 'Gurugram', city: 'Gurugram', state: 'Haryana', deliveryDays: 3, serviceable: true, codAvailable: true, standardRate: 50, expressRate: 110 },
    { pincodePrefix: '201', regionName: 'Noida', city: 'Noida', state: 'Uttar Pradesh', deliveryDays: 3, serviceable: true, codAvailable: true, standardRate: 50, expressRate: 110 },
    { pincodePrefix: '400', regionName: 'Mumbai Metro', city: 'Mumbai', state: 'Maharashtra', deliveryDays: 3, serviceable: true, codAvailable: true, standardRate: 60, expressRate: 130 },
    { pincodePrefix: '411', regionName: 'Pune', city: 'Pune', state: 'Maharashtra', deliveryDays: 4, serviceable: true, codAvailable: true, standardRate: 60, expressRate: 130 },
    { pincodePrefix: '560', regionName: 'Bengaluru', city: 'Bengaluru', state: 'Karnataka', deliveryDays: 4, serviceable: true, codAvailable: true, standardRate: 60, expressRate: 140 },
    { pincodePrefix: '500', regionName: 'Hyderabad', city: 'Hyderabad', state: 'Telangana', deliveryDays: 4, serviceable: true, codAvailable: true, standardRate: 60, expressRate: 140 },
    { pincodePrefix: '600', regionName: 'Chennai', city: 'Chennai', state: 'Tamil Nadu', deliveryDays: 5, serviceable: true, codAvailable: true, standardRate: 70, expressRate: 150 },
    { pincodePrefix: '700', regionName: 'Kolkata', city: 'Kolkata', state: 'West Bengal', deliveryDays: 4, serviceable: true, codAvailable: true, standardRate: 65, expressRate: 140 },
    { pincodePrefix: '380', regionName: 'Ahmedabad', city: 'Ahmedabad', state: 'Gujarat', deliveryDays: 3, serviceable: true, codAvailable: true, standardRate: 50, expressRate: 110 },
    { pincodePrefix: '226', regionName: 'Lucknow', city: 'Lucknow', state: 'Uttar Pradesh', deliveryDays: 3, serviceable: true, codAvailable: true, standardRate: 55, expressRate: 120 },
    { pincodePrefix: '160', regionName: 'Chandigarh', city: 'Chandigarh', state: 'Chandigarh', deliveryDays: 3, serviceable: true, codAvailable: true, standardRate: 55, expressRate: 120 },
    { pincodePrefix: '682', regionName: 'Kochi', city: 'Kochi', state: 'Kerala', deliveryDays: 5, serviceable: true, codAvailable: false, standardRate: 80, expressRate: 160 },
  ]);

  // 9. Sample Order for Guest Tracking & Admin Dashboard Demo
  const [sampleOrder] = await db
    .insert(orders)
    .values({
      orderNumber: 'RA-2026-1001',
      customerName: 'Ananya Sharma',
      customerEmail: 'ananya.sharma@example.in',
      customerPhone: '+91 98290 11223',
      shippingAddress: {
        fullName: 'Ananya Sharma',
        phone: '+91 98290 11223',
        line1: '14, Malviya Nagar',
        line2: 'Near Gaurav Tower',
        city: 'Jaipur',
        state: 'Rajasthan',
        pincode: '302017',
        country: 'India',
      },
      shippingMethod: 'standard',
      paymentMethod: 'razorpay',
      paymentStatus: 'paid',
      razorpayOrderId: 'order_RA_demo1001',
      razorpayPaymentId: 'pay_RA_demo1001',
      orderStatus: 'shipped',
      subtotal: 948,
      discountAmount: 95,
      gstAmount: 91,
      shippingFee: 0,
      codFee: 0,
      totalAmount: 853,
      couponCode: 'RANA10',
      trackingNumber: 'SR-JAI-8849201',
      courierName: 'Shiprocket / Delhivery Surface',
      timeline: [
        {
          status: 'placed',
          title: 'Order Placed',
          description: 'Payment confirmed via UPI & order received at Jaipur Kitchen.',
          timestamp: new Date(Date.now() - 86400000 * 2).toISOString(),
        },
        {
          status: 'packed',
          title: 'Hand-Packed & Sealed',
          description: 'Induction-sealed glass jars cushioned in eco-kraft sleeves.',
          timestamp: new Date(Date.now() - 86400000).toISOString(),
        },
        {
          status: 'shipped',
          title: 'Dispatched via Delhivery',
          description: 'Tracking ID SR-JAI-8849201 picked up from C-Scheme hub.',
          timestamp: new Date(Date.now() - 3600000 * 6).toISOString(),
        },
      ],
    })
    .returning();

  await db.insert(orderItems).values([
    {
      orderId: sampleOrder.id,
      productId: firstProdId,
      variantId: insertedVariantMap['RA-KAI-500'],
      productName: 'Rajasthani Kacchi Kairi Aam Achar',
      variantLabel: '500g',
      sku: 'RA-KAI-500',
      quantity: 1,
      unitPrice: 449,
      totalPrice: 449,
    },
    {
      orderId: sampleOrder.id,
      productId: garlicProdId,
      variantId: insertedVariantMap['RA-LEH-500'],
      productName: 'Pahadi Lehsun Roasted Garlic Pickle',
      variantLabel: '500g',
      sku: 'RA-LEH-500',
      quantity: 1,
      unitPrice: 499,
      totalPrice: 499,
    },
  ]);

  // Ensure rating/review count reflects seed reviews cleanly
  await db
    .update(products)
    .set({ reviewCount: 184 })
    .where(eq(products.id, firstProdId));

  await runPhase8SeedEnhancements();
  await runPhase9SeedEnhancements();
}

/**
 * Idempotent upgrade sync for already-seeded databases (runs safely on Phase 3 startup / db:seed).
 * Ensures 8 categories, 4 banners, 3+ gift combos, Jain specials, 7+ reviews, and homeSections settings exist.
 */
async function syncStorefrontEnhancements(forceSettings = false): Promise<void> {
  // 1. Ensure settings contain announcements, homeSections, stats, and Phase 5 pricing rules
  const [storeRow] = await db.select().from(settings).where(eq(settings.key, 'store'));
  if (storeRow) {
    const val = (storeRow.value ?? {}) as Record<string, unknown>;
    const needsSync =
      forceSettings ||
      !Array.isArray(val.homeSections) ||
      !val.stats ||
      typeof val.codMaxLimit !== 'number' ||
      typeof val.gstInclusive !== 'boolean' ||
      !val.businessState ||
      !Array.isArray(val.blockedCodPincodes) ||
      typeof val.returnWindowDays !== 'number';
    if (needsSync) {
      await db
        .update(settings)
        .set({
          value: {
            ...val,
            codMaxLimit: typeof val.codMaxLimit === 'number' ? val.codMaxLimit : 5000,
            gstInclusive: typeof val.gstInclusive === 'boolean' ? val.gstInclusive : true,
            businessState: typeof val.businessState === 'string' ? val.businessState : 'Rajasthan',
            blockedCodPincodes: Array.isArray(val.blockedCodPincodes)
              ? val.blockedCodPincodes
              : ['999001', '799001'],
            codConfirmationThreshold:
              typeof val.codConfirmationThreshold === 'number'
                ? val.codConfirmationThreshold
                : 2500,
            returnWindowDays:
              typeof val.returnWindowDays === 'number' ? val.returnWindowDays : 7,
            announcements: Array.isArray(val.announcements)
              ? val.announcements
              : [
                  'Free Pan-India Shipping above ₹699 · Use code RANA10 for 10% off',
                  'Summer Ramkela Mango & Banarasi Lal Mirch Batches Freshly Sun-Cured',
                  'NRI Travel-Safe Leak-Lock Gift Hampers — Ready for Domestic & International Flights',
                ],
            homeSections: Array.isArray(val.homeSections)
              ? val.homeSections
              : DEFAULT_HOME_SECTIONS,
            stats: val.stats || DEFAULT_HOME_STATS,
          },
          updatedAt: new Date(),
        })
        .where(eq(settings.key, 'store'));
    }
  }

  // 2. Ensure 8 categories exist
  const extraCats = [
    {
      name: 'Rajasthani Specials',
      nameHi: 'राजस्थानी विशेष',
      slug: 'regional-rajasthani',
      description: 'Rare desert ker sangri, lasoda (gunda), and Mathania chilli heirloom recipes.',
      image: IMG_STORY,
      sortOrder: 7,
    },
    {
      name: 'Jain & Oil-Free',
      nameHi: 'जैन व बिना तेल',
      slug: 'jain-specials',
      description: 'Zero-onion, zero-garlic & low-oil homestyle pickles cured purely in sunlight.',
      image: IMG_NIMBU_AMLA,
      sortOrder: 8,
    },
  ];
  for (const cat of extraCats) {
    await db.insert(categories).values(cat).onConflictDoNothing();
  }

  const allCats = await db.select().from(categories);
  const catBySlug = Object.fromEntries(allCats.map((c) => [c.slug, c.id]));

  if (catBySlug['regional-rajasthani']) {
    await db
      .update(products)
      .set({ categoryId: catBySlug['regional-rajasthani'] })
      .where(eq(products.slug, 'ker-sangri-lasoda-medley'));
  }

  // 3. Ensure 3rd combo & Jain Special product exist
  const existingProds = await db.select({ id: products.id, slug: products.slug }).from(products);
  const existingSlugs = new Set(existingProds.map((p) => p.slug));

  const missingProducts = [
    {
      name: 'Grand Festive Family Pantry Box (5 × 250g)',
      nameHi: 'ग्रैंड फेस्टिव फैमिली बॉक्स',
      slug: 'grand-festive-family-box',
      categoryId: catBySlug['gift-hampers'],
      shortDesc:
        'Five bestselling heirloom jars in a keepsake cotton box with brass spoon & handwritten greeting card.',
      description:
        'Our flagship family celebration box pairing Raw Mango, Stuffed Red Chilli, Zero-Oil Lemon, Sweet Chhunda, and Punjabi Mixed Veg pickles—curated for weddings, housewarmings, and festive gifting.',
      ingredients:
        '250g each of Kacchi Kairi Mango, Bharwa Lal Mirch, Oil-Free Nimbu, Mango Chhunda, Gajar-Gobhi.',
      nutritionInfo: {
        servingSize: '15g',
        calories: '40 kcal',
        protein: '0.5g',
        carbs: '4.2g',
        fat: '2.3g',
        sodium: '340mg',
      },
      storageTips: 'Includes custom printed greeting card & shockproof sleeves.',
      shelfLife: '12 Months',
      spiceLevel: 3,
      isOilFree: false,
      isJainFriendly: true,
      isVegetarian: true,
      isBestseller: true,
      isNewArrival: false,
      isFeatured: true,
      gstRate: 12,
      tags: ['Gift Box', 'Family Pack', 'Festive Combo'],
      images: [IMG_GIFT, IMG_MANGO],
      seoTitle: 'Grand Festive Family Pantry Box (5 × 250g) | Rana Aachar',
      seoDescription:
        'Five bestselling heirloom jars in a keepsake cotton box with brass spoon & handwritten greeting card.',
      ratingAvg: '4.97',
      reviewCount: 114,
      variants: [
        { weightLabel: 'Set of 5 (1.25kg)', sku: 'RA-GFT-FAM5', price: 1199, mrp: 1499, stock: 18 },
        { weightLabel: 'Royal Set (2.5kg)', sku: 'RA-GFT-FAM10', price: 2249, mrp: 2799, stock: 8 },
      ],
    },
    {
      name: 'Jain Zero-Oil Nimbu & Raw Mango Duo',
      nameHi: 'जैन बिना तेल नींबू व आम अचार',
      slug: 'jain-zero-oil-nimbu-mango',
      categoryId: catBySlug['jain-specials'],
      shortDesc:
        'Sattvic zero-onion, zero-garlic, oil-free raw mango and kagzi lemon cured in rock salt & hing.',
      description:
        'Prepared in a dedicated Sattvic courtyard section strictly without onion, garlic, or root vegetables. Cured in Himalayan sendha namak, raw mango juice, roasted jeera, and pure hing.',
      ingredients:
        'Kagzi Lemon (42%), Raw Mango (34%), Rock Salt, Organic Jaggery, Roasted Cumin, Pure Hing, Black Pepper.',
      nutritionInfo: {
        servingSize: '15g',
        calories: '24 kcal',
        protein: '0.2g',
        carbs: '5.6g',
        fat: '0.0g',
        sodium: '330mg',
      },
      storageTips: 'Store dry at room temperature; safe for daily fasting & Jain kitchens.',
      shelfLife: '16 Months',
      spiceLevel: 2,
      isOilFree: true,
      isJainFriendly: true,
      isVegetarian: true,
      isBestseller: false,
      isNewArrival: true,
      isFeatured: false,
      gstRate: 12,
      tags: ['Jain Friendly', 'Oil-Free', 'Sattvic'],
      images: [IMG_NIMBU_AMLA, IMG_MANGO],
      seoTitle: 'Jain Zero-Oil Nimbu & Raw Mango Duo | Rana Aachar',
      seoDescription:
        'Sattvic zero-onion, zero-garlic, oil-free raw mango and kagzi lemon cured in rock salt & hing.',
      ratingAvg: '4.90',
      reviewCount: 64,
      variants: [
        { weightLabel: '250g', sku: 'RA-JAIN-250', price: 239, mrp: 279, stock: 30 },
        { weightLabel: '500g', sku: 'RA-JAIN-500', price: 429, mrp: 499, stock: 22 },
      ],
    },
  ];

  for (const spec of missingProducts) {
    if (!spec.categoryId || existingSlugs.has(spec.slug)) continue;
    const { variants, ...prodData } = spec;
    const [inserted] = await db.insert(products).values(prodData).returning();
    for (const v of variants) {
      await db
        .insert(productVariants)
        .values({ productId: inserted.id, ...v, active: true })
        .onConflictDoNothing();
    }
  }

  // 4. Ensure 4 banners exist
  const existingBanners = await db.select().from(banners);
  if (existingBanners.length < 4) {
    const existingSortOrders = new Set(existingBanners.map((b) => b.sortOrder));
    const missingBanners = [
      {
        title: 'Zero-Oil Digestive Nimbu & Amla',
        subtitle:
          'Kagzi lemons and wild Pratapgarh amlas slow-matured in Kolhapuri jaggery and sendha namak.',
        ctaLabel: 'Shop Oil-Free Range',
        ctaHref: '/shop?oilFree=true',
        image: IMG_NIMBU_AMLA,
        active: true,
        sortOrder: 3,
      },
      {
        title: 'Heirloom Ker Sangri & Winter Batches',
        subtitle:
          'Rare Rajasthani desert berries, red carrots, and Banarasi chillies jarred weekly from fresh mandis.',
        ctaLabel: 'Discover Regional Specials',
        ctaHref: '/shop?category=regional-rajasthani',
        image: IMG_STORY,
        active: true,
        sortOrder: 4,
      },
    ];
    for (const b of missingBanners) {
      if (!existingSortOrders.has(b.sortOrder)) {
        await db.insert(banners).values(b);
      }
    }
  }

  // 5. Ensure 22+ varied approved reviews exist across products (with ratings 1-5 & helpful counts)
  const existingReviews = await db.select({ id: reviews.id }).from(reviews);
  if (existingReviews.length < 22 && existingProds.length > 0) {
    const bySlug = Object.fromEntries(existingProds.map((p) => [p.slug, p.id]));
    const mangoId = bySlug['rajasthani-kacchi-kairi-aam-achar'] ?? existingProds[0].id;
    const mirchId = bySlug['banarasi-bharwa-lal-mirch'] ?? existingProds[0].id;
    const garlicId = bySlug['pahadi-lehsun-garlic-pickle'] ?? existingProds[0].id;
    const nimbuId = bySlug['oil-free-nimbu-khatta-meetha'] ?? existingProds[0].id;
    const kerId = bySlug['ker-sangri-lasoda-medley'] ?? existingProds[0].id;
    const giftId = bySlug['royal-heritage-trio-gift-box'] ?? existingProds[0].id;
    const amlaId = bySlug['amla-ginger-turmeric-immunity'] ?? existingProds[0].id;

    const batchReviews = [
      {
        productId: mangoId,
        authorName: 'Prakash Agarwal, Jaipur',
        rating: 5,
        title: 'Authentic Ramkela crunch that lasts all year',
        comment:
          'Even after eight months in the pantry, the mango cubes remain firm and soaked in fragrant rai-saunf oil.',
        photos: [IMG_MANGO],
        helpfulCount: 18,
        verifiedPurchase: true,
        status: 'approved',
      },
      {
        productId: mangoId,
        authorName: 'Deepika Nair, Kochi',
        rating: 4,
        title: 'Balanced spices and zero synthetic tang',
        comment:
          'Wonderful mustard oil aroma and generous masala coating. Would love a slightly more medium-hot variant option.',
        photos: [],
        helpfulCount: 9,
        verifiedPurchase: true,
        status: 'approved',
      },
      {
        productId: mangoId,
        authorName: 'Rohan Saxena, Noida',
        rating: 5,
        title: 'Staple with Saturday aloo parathas',
        comment:
          'The hing and fenugreek finish is unmistakably homemade. Glass jar arrived cushioned in thick kraft sleeves.',
        photos: [IMG_STORY],
        helpfulCount: 14,
        verifiedPurchase: true,
        status: 'approved',
      },
      {
        productId: mangoId,
        authorName: 'Sunita Verma, Bhopal',
        rating: 3,
        title: 'Tasty masala, wished for smaller mango cuts',
        comment:
          'Flavour is authentic and earthy, though a couple of pieces in my 500g jar were quite large for lunchboxes.',
        photos: [],
        helpfulCount: 4,
        verifiedPurchase: true,
        status: 'approved',
      },
      {
        productId: mangoId,
        authorName: 'Arvind Tiwari, Kanpur',
        rating: 4,
        title: 'Classic North Indian pantry taste',
        comment:
          'Clean mustard oil without bitterness. Pairs effortlessly with plain khichdi and curd.',
        photos: [],
        helpfulCount: 7,
        verifiedPurchase: true,
        status: 'approved',
      },
      {
        productId: mangoId,
        authorName: 'Smita Kulkarni, Nagpur',
        rating: 2,
        title: 'Slightly too oily for my preference',
        comment:
          'High quality ingredients and aroma, though I prefer oil-free varieties—switching to the Nimbu jar next time.',
        photos: [],
        helpfulCount: 3,
        verifiedPurchase: false,
        status: 'approved',
      },
      {
        productId: mirchId,
        authorName: 'Shalini Mishra, Varanasi',
        rating: 5,
        title: 'True Banarasi winter bharwa texture',
        comment:
          'The amchur and ajwain stuffing holds inside the chilli skin even when sliced on hot rotis.',
        photos: [IMG_GARLIC_CHILLI],
        helpfulCount: 16,
        verifiedPurchase: true,
        status: 'approved',
      },
      {
        productId: mirchId,
        authorName: 'Gaurav Bansal, Gurugram',
        rating: 4,
        title: 'Generous stuffing, well balanced heat',
        comment:
          'Medium-fiery rather than scorching, so the roasted fennel notes really shine through.',
        photos: [],
        helpfulCount: 6,
        verifiedPurchase: true,
        status: 'approved',
      },
      {
        productId: garlicId,
        authorName: 'Pooja Choudhary, Pune',
        rating: 5,
        title: 'Fiery garlic heaven for dal-tadka',
        comment:
          'Whole cloves softened in tamarind and Mathania chilli—adds instant warmth to winter dinners.',
        photos: [IMG_GARLIC_CHILLI],
        helpfulCount: 12,
        verifiedPurchase: true,
        status: 'approved',
      },
      {
        productId: garlicId,
        authorName: 'Karanjit Gill, Chandigarh',
        rating: 4,
        title: 'Pungent, rich, and aromatic',
        comment:
          'Zero artificial garlic paste flavour—you can taste whole slow-tempered cloves.',
        photos: [],
        helpfulCount: 5,
        verifiedPurchase: true,
        status: 'approved',
      },
      {
        productId: nimbuId,
        authorName: 'Bhavna Parekh, Surat',
        rating: 5,
        title: 'Guilt-free zero-oil sweetness',
        comment:
          'Dark Kolhapuri jaggery syrup feels clean on the palate and aids digestion after festive meals.',
        photos: [IMG_NIMBU_AMLA],
        helpfulCount: 11,
        verifiedPurchase: true,
        status: 'approved',
      },
      {
        productId: nimbuId,
        authorName: 'Nandini Rao, Hyderabad',
        rating: 4,
        title: 'Soft kagzi lemon rinds',
        comment:
          'No bitter pith at all. Clearly sun-matured patiently rather than pressure boiled.',
        photos: [],
        helpfulCount: 8,
        verifiedPurchase: true,
        status: 'approved',
      },
      {
        productId: kerId,
        authorName: 'Devendra Singhvi, Jodhpur',
        rating: 5,
        title: 'Rare desert harvest done right',
        comment:
          'Hard to find authentic gunda and ker sangri outside Rajasthan. Brings Marwar straight to Mumbai.',
        photos: [IMG_STORY],
        helpfulCount: 15,
        verifiedPurchase: true,
        status: 'approved',
      },
      {
        productId: amlaId,
        authorName: 'Dr. Ashwini Joshi, Pune',
        rating: 5,
        title: 'Crisp ginger strands & wild amla',
        comment:
          'Fresh turmeric root and ajwain balance the tart gooseberry cleanly. Part of my morning breakfast.',
        photos: [],
        helpfulCount: 10,
        verifiedPurchase: true,
        status: 'approved',
      },
      {
        productId: giftId,
        authorName: 'Aarav Khanna, New Delhi',
        rating: 5,
        title: 'Gifted 12 boxes to overseas clients',
        comment:
          'Every single recipient raved about the brass tasting spoon and airtight seal.',
        photos: [IMG_GIFT],
        helpfulCount: 13,
        verifiedPurchase: true,
        status: 'approved',
      },
      {
        productId: mangoId,
        authorName: 'Manoj Deshpande, Nashik',
        rating: 1,
        title: 'Outer carton dented in transit (jar replaced quickly)',
        comment:
          'Courier bruised the outer sleeve, though the induction seal remained intact. Support promptly sent a fresh box.',
        photos: [],
        helpfulCount: 2,
        verifiedPurchase: true,
        status: 'approved',
      },
    ];

    const needed = Math.max(0, 22 - existingReviews.length);
    if (needed > 0) {
      await db.insert(reviews).values(batchReviews.slice(0, Math.max(needed, batchReviews.length)));
    }
  }

  // 6. Phase 4 variant stock diversity: ensure low-stock and out-of-stock variants exist for Notify-Me & badges
  const lowStockSkus = ['RA-BLM-1000', 'RA-GFT-FAM10'];
  for (const sku of lowStockSkus) {
    await db
      .update(productVariants)
      .set({ stock: 4 })
      .where(eq(productVariants.sku, sku));
  }
  const outOfStockSkus = ['RA-KER-1000', 'RA-KAI-1000'];
  for (const sku of outOfStockSkus) {
    await db
      .update(productVariants)
      .set({ stock: 0 })
      .where(eq(productVariants.sku, sku));
  }

  // 7. Ensure servingSuggestions is populated thoughtfully per product category
  await db
    .update(products)
    .set({
      servingSuggestions:
        'Serve 1 teaspoon alongside hot dal-chawal, stuffed parathas, bajra roti, or evening mathri.',
    })
    .where(eq(products.servingSuggestions, 'Pair with hot dal-chawal, stuffed parathas, khichdi, or crisp mathri.'));

  // 8. Additional shipping rates for Phase 4 pincode checker coverage
  const extraShipping = [
    {
      pincodePrefix: '799',
      regionName: 'Agartala / North-East Express',
      city: 'Agartala',
      state: 'Tripura',
      deliveryDays: 6,
      serviceable: true,
      codAvailable: false,
      standardRate: 90,
      expressRate: 180,
    },
    {
      pincodePrefix: '999',
      regionName: 'Non-Serviceable Test Zone',
      city: 'Restricted APO/Test Zone',
      state: 'India',
      deliveryDays: 0,
      serviceable: false,
      codAvailable: false,
      standardRate: 0,
      expressRate: 0,
    },
  ];
  for (const sr of extraShipping) {
    await db.insert(shippingRates).values(sr).onConflictDoNothing();
  }

  // 9. Ensure Phase 5 realistic coupons exist (6+ active public + 1 past-expiry for verification)
  const mangoCat = catBySlug['mango-pickles'];
  const chilliCat = catBySlug['chilli-garlic'];
  const phase5Coupons = [
    {
      code: 'RANA10',
      description: '10% off orders above ₹499 (max ₹200)',
      type: 'percentage',
      value: 10,
      minCartValue: 499,
      maxDiscount: 200,
      usageLimit: 1000,
      perUserLimit: 3,
      firstOrderOnly: false,
      applicableCategoryIds: [] as number[],
      applicableProductIds: [] as number[],
      excludedProductIds: [] as number[],
      isPublic: true,
      active: true,
    },
    {
      code: 'WELCOME10',
      description: '10% off your first Rana Aachar order above ₹399 (max ₹150)',
      type: 'percentage',
      value: 10,
      minCartValue: 399,
      maxDiscount: 150,
      usageLimit: 2000,
      perUserLimit: 1,
      firstOrderOnly: true,
      applicableCategoryIds: [] as number[],
      applicableProductIds: [] as number[],
      excludedProductIds: [] as number[],
      isPublic: true,
      active: true,
    },
    {
      code: 'FREESHIP',
      description: 'Complimentary Pan-India standard shipping on orders above ₹449',
      type: 'free_shipping',
      value: 0,
      minCartValue: 449,
      maxDiscount: null,
      usageLimit: 1500,
      perUserLimit: 5,
      firstOrderOnly: false,
      applicableCategoryIds: [] as number[],
      applicableProductIds: [] as number[],
      excludedProductIds: [] as number[],
      isPublic: true,
      active: true,
    },
    {
      code: 'FESTIVE15',
      description: '15% off celebrations & gifting above ₹999 (max ₹350)',
      type: 'percentage',
      value: 15,
      minCartValue: 999,
      maxDiscount: 350,
      usageLimit: 500,
      perUserLimit: 2,
      firstOrderOnly: false,
      applicableCategoryIds: [] as number[],
      applicableProductIds: [] as number[],
      excludedProductIds: [] as number[],
      isPublic: true,
      active: true,
    },
    {
      code: 'FIRSTJAR',
      description: 'Flat ₹75 off your first pantry jar above ₹399',
      type: 'flat',
      value: 75,
      minCartValue: 399,
      maxDiscount: 75,
      usageLimit: 500,
      perUserLimit: 1,
      firstOrderOnly: true,
      applicableCategoryIds: [] as number[],
      applicableProductIds: [] as number[],
      excludedProductIds: [] as number[],
      isPublic: true,
      active: true,
    },
    {
      code: 'FESTIVE200',
      description: 'Flat ₹200 off large family & NRI boxes above ₹1,499',
      type: 'flat',
      value: 200,
      minCartValue: 1499,
      maxDiscount: 200,
      usageLimit: 300,
      perUserLimit: 2,
      firstOrderOnly: false,
      applicableCategoryIds: [] as number[],
      applicableProductIds: [] as number[],
      excludedProductIds: [] as number[],
      isPublic: true,
      active: true,
    },
    {
      code: 'MANGOCHILLI12',
      description: '12% off Mango & Chilli Pickles above ₹499',
      type: 'percentage',
      value: 12,
      minCartValue: 499,
      maxDiscount: 180,
      usageLimit: 400,
      perUserLimit: 3,
      firstOrderOnly: false,
      applicableCategoryIds: [mangoCat, chilliCat].filter(Boolean),
      applicableProductIds: [] as number[],
      excludedProductIds: [] as number[],
      isPublic: true,
      active: true,
    },
    {
      code: 'SUMMEROLD',
      description: 'Seasonal expired promo (for expiry check)',
      type: 'flat',
      value: 50,
      minCartValue: 299,
      maxDiscount: 50,
      usageLimit: 100,
      perUserLimit: 1,
      firstOrderOnly: false,
      applicableCategoryIds: [] as number[],
      applicableProductIds: [] as number[],
      excludedProductIds: [] as number[],
      isPublic: false,
      expiresAt: new Date('2024-06-01T00:00:00Z'),
      active: true,
    },
  ];
  for (const cp of phase5Coupons) {
    await db
      .insert(coupons)
      .values(cp)
      .onConflictDoUpdate({
        target: coupons.code,
        set: {
          description: cp.description,
          type: cp.type,
          value: cp.value,
          minCartValue: cp.minCartValue,
          maxDiscount: cp.maxDiscount,
          perUserLimit: cp.perUserLimit,
          firstOrderOnly: cp.firstOrderOnly,
          applicableCategoryIds: cp.applicableCategoryIds,
          isPublic: cp.isPublic,
          ...(cp.expiresAt ? { expiresAt: cp.expiresAt } : {}),
          active: cp.active,
        },
      });
  }

  // 10. Seed Role-Based Users (super_admin, staff, customer 1 + customer 2) + sample cart, wishlist, addresses, orders, reviews
  async function ensureSeedAccount(spec: {
    email: string;
    name: string;
    phone: string;
    password: string;
    role: 'super_admin' | 'staff' | 'customer';
    birthday?: string;
    phoneVerified?: boolean;
  }) {
    const [existing] = await db.select().from(users).where(eq(users.email, spec.email));
    if (existing) {
      if (!existing.passwordHash) {
        const [updated] = await db
          .update(users)
          .set({
            passwordHash: hashPassword(spec.password),
            role: spec.role,
            emailVerified: true,
          })
          .where(eq(users.id, existing.id))
          .returning();
        return updated;
      }
      return existing;
    }
    const [created] = await db
      .insert(users)
      .values({
        uid: `seed_${crypto.randomUUID()}`,
        email: spec.email,
        name: spec.name,
        phone: spec.phone,
        phoneVerified: Boolean(spec.phoneVerified),
        birthday: spec.birthday ?? null,
        passwordHash: hashPassword(spec.password),
        role: spec.role,
        emailVerified: true,
        authProviders: ['password'],
      })
      .returning();
    return created;
  }

  const isProdSeed = process.env.NODE_ENV === 'production';
  if (!isProdSeed) {
    await ensureSeedAccount({
      email: 'admin@ranaaachar.in',
      name: 'Rajendra Singh Rana',
      phone: '9829044112',
      password: 'Admin@Rana2026',
      role: 'super_admin',
      phoneVerified: true,
    });

    await ensureSeedAccount({
      email: 'kitchen.staff@ranaaachar.in',
      name: 'Meenakshi Rathore',
      phone: '9829044118',
      password: 'Staff@Rana2026',
      role: 'staff',
      phoneVerified: true,
    });
  }

  const sampleUser = isProdSeed
    ? null
    : await ensureSeedAccount({
        email: 'priya.verma@ranaaachar.in',
        name: 'Priya Verma',
        phone: '9829055441',
        password: 'Customer@123',
        role: 'customer',
        birthday: '1991-08-14',
        phoneVerified: true,
      });

  const secondCustomer = isProdSeed
    ? null
    : await ensureSeedAccount({
        email: 'rohan.sharma@ranaaachar.in',
        name: 'Rohan Sharma',
        phone: '9811122334',
        password: 'Customer@123',
        role: 'customer',
        phoneVerified: true,
      });

  if (sampleUser) {
    const allVars = await db.select().from(productVariants);
    const allProdRows = await db.select().from(products);
    const kairiVar = allVars.find((v) => v.sku === 'RA-KAI-500') ?? allVars[0];
    const nimbuVar =
      allVars.find((v) => v.sku === 'RA-NIM-250') ??
      allVars.find((v) => v.sku === 'RA-JAIN-250') ??
      allVars[1];
    const garlicVar = allVars.find((v) => v.sku === 'RA-LEH-500') ?? allVars[2];
    const giftVar = allVars.find((v) => v.sku === 'RA-GFT-FAM5') ?? allVars[0];

    const [existingCart] = await db.select().from(carts).where(eq(carts.userId, sampleUser.id));
    if (!existingCart && kairiVar) {
      const [createdCart] = await db
        .insert(carts)
        .values({
          userId: sampleUser.id,
          email: sampleUser.email,
          couponCode: 'RANA10',
          giftWrap: true,
          giftMessage: 'With warm wishes from Jaipur!',
          orderNote: 'Please pack jars upright in travel wrap.',
        })
        .returning();
      await db.insert(cartItems).values({
        cartId: createdCart.id,
        productId: kairiVar.productId,
        variantId: kairiVar.id,
        quantity: 1,
        priceSnapshot: kairiVar.price,
      });
      if (nimbuVar) {
        await db.insert(cartItems).values({
          cartId: createdCart.id,
          productId: nimbuVar.productId,
          variantId: nimbuVar.id,
          quantity: 1,
          priceSnapshot: nimbuVar.price,
        });
      }
    }

    const sampleWishlistTargets = allVars.slice(0, 3);
    for (let idx = 0; idx < sampleWishlistTargets.length; idx++) {
      const v = sampleWishlistTargets[idx];
      const existingWish = await db
        .select()
        .from(wishlists)
        .where(and(eq(wishlists.userId, sampleUser.id), eq(wishlists.productId, v.productId)));
      if (existingWish.length === 0) {
        await db
          .insert(wishlists)
          .values({
            userId: sampleUser.id,
            productId: v.productId,
            addedPrice: idx === 0 ? v.price + 40 : v.price,
          })
          .onConflictDoNothing();
      }
    }

    // Seed 3 addresses for Priya Verma
    const existingAddrs = await db
      .select({ id: addresses.id })
      .from(addresses)
      .where(eq(addresses.userId, sampleUser.id));
    if (existingAddrs.length === 0) {
      await db.insert(addresses).values([
        {
          userId: sampleUser.id,
          label: 'Home',
          addressType: 'home',
          fullName: 'Priya Verma',
          phone: '9829055441',
          line1: '24, Gayatri Nagar, Civil Lines',
          line2: '2nd Floor',
          landmark: 'Near Raj Bhavan Circle',
          city: 'Jaipur',
          state: 'Rajasthan',
          pincode: '302006',
          country: 'India',
          isDefault: true,
        },
        {
          userId: sampleUser.id,
          label: 'Studio Office',
          addressType: 'work',
          fullName: 'Priya Verma',
          phone: '9829055441',
          line1: 'Plot 12, Ahinsa Circle, C-Scheme',
          line2: 'Suite 304',
          landmark: 'Opposite Heritage Courtyard',
          city: 'Jaipur',
          state: 'Rajasthan',
          pincode: '302001',
          country: 'India',
          isDefault: false,
        },
        {
          userId: sampleUser.id,
          label: 'Parents Home',
          addressType: 'other',
          fullName: 'Suresh Verma',
          phone: '9414011223',
          line1: '9, Fateh Sagar Promenade',
          line2: '',
          landmark: 'Near Sahelion Ki Bari',
          city: 'Udaipur',
          state: 'Rajasthan',
          pincode: '313001',
          country: 'India',
          isDefault: false,
        },
      ]);
    }

    // Seed 3 orders across delivered, shipped, and placed for Priya Verma
    const priyaOrderSpecs = [
      {
        orderNumber: 'RA-2026-2001',
        orderStatus: 'delivered',
        paymentMethod: 'razorpay',
        paymentStatus: 'paid',
        trackingNumber: 'SR-JAI-910412',
        courierName: 'Shiprocket / Delhivery Express',
        variant: kairiVar,
        daysAgo: 14,
      },
      {
        orderNumber: 'RA-2026-2002',
        orderStatus: 'shipped',
        paymentMethod: 'razorpay',
        paymentStatus: 'paid',
        trackingNumber: 'SR-JAI-918820',
        courierName: 'BlueDart Surface',
        variant: garlicVar,
        daysAgo: 3,
      },
      {
        orderNumber: 'RA-2026-2003',
        orderStatus: 'placed',
        paymentMethod: 'cod',
        paymentStatus: 'pending',
        trackingNumber: null,
        courierName: 'Shiprocket Standard',
        variant: giftVar,
        daysAgo: 0,
      },
    ];

    for (const spec of priyaOrderSpecs) {
      if (!spec.variant) continue;
      const [existsOrd] = await db
        .select({ id: orders.id })
        .from(orders)
        .where(eq(orders.orderNumber, spec.orderNumber));
      if (existsOrd) continue;

      const prod = allProdRows.find((p) => p.id === spec.variant!.productId);
      const baseTs = Date.now() - spec.daysAgo * 86400000;
      const timeline = [
        {
          status: 'placed',
          title: 'Order Placed',
          description: 'Order received at our Jaipur Heritage Courtyard kitchen.',
          timestamp: new Date(baseTs).toISOString(),
        },
      ];
      if (spec.orderStatus === 'shipped' || spec.orderStatus === 'delivered') {
        timeline.push(
          {
            status: 'packed',
            title: 'Induction Sealed & Packed',
            description: 'Glass jars cushioned in leak-proof kraft sleeves.',
            timestamp: new Date(baseTs + 3600000 * 8).toISOString(),
          },
          {
            status: 'shipped',
            title: 'Dispatched via Courier',
            description: `Handed over to ${spec.courierName} (${spec.trackingNumber}).`,
            timestamp: new Date(baseTs + 86400000).toISOString(),
          }
        );
      }
      if (spec.orderStatus === 'delivered') {
        timeline.push({
          status: 'delivered',
          title: 'Delivered to Doorstep',
          description: 'Signed by Priya Verma in Civil Lines, Jaipur.',
          timestamp: new Date(baseTs + 86400000 * 3).toISOString(),
        });
      }

      const codFee = spec.paymentMethod === 'cod' ? 40 : 0;
      const subtotal = spec.variant.price;
      const gstAmount = Math.round(subtotal - subtotal / 1.12);
      const [insertedOrd] = await db
        .insert(orders)
        .values({
          orderNumber: spec.orderNumber,
          userId: sampleUser.id,
          customerName: sampleUser.name,
          customerEmail: sampleUser.email,
          customerPhone: sampleUser.phone || '9829055441',
          shippingAddress: {
            fullName: 'Priya Verma',
            phone: '9829055441',
            line1: '24, Gayatri Nagar, Civil Lines',
            line2: '2nd Floor',
            city: 'Jaipur',
            state: 'Rajasthan',
            pincode: '302006',
            country: 'India',
          },
          shippingMethod: 'standard',
          paymentMethod: spec.paymentMethod,
          paymentStatus: spec.paymentStatus,
          orderStatus: spec.orderStatus,
          subtotal,
          discountAmount: 0,
          gstAmount,
          shippingFee: 0,
          codFee,
          totalAmount: subtotal + codFee,
          trackingNumber: spec.trackingNumber,
          courierName: spec.courierName,
          timeline,
          createdAt: new Date(baseTs),
          updatedAt: new Date(baseTs),
        })
        .returning();

      await db.insert(orderItems).values({
        orderId: insertedOrd.id,
        productId: spec.variant.productId,
        variantId: spec.variant.id,
        productName: prod?.name || 'Rana Aachar Pickle Jar',
        variantLabel: spec.variant.weightLabel,
        sku: spec.variant.sku,
        quantity: 1,
        unitPrice: spec.variant.price,
        totalPrice: spec.variant.price,
      });
    }

    // Seed 2 reviews linked to Priya Verma (one approved, one pending moderation)
    const priyaReviews = await db
      .select({ id: reviews.id })
      .from(reviews)
      .where(eq(reviews.userId, sampleUser.id));
    if (priyaReviews.length === 0 && kairiVar) {
      await db.insert(reviews).values([
        {
          productId: kairiVar.productId,
          userId: sampleUser.id,
          authorName: 'Priya Verma, Jaipur',
          rating: 5,
          title: 'Just like Dadi used to sun-cure on the terrace',
          comment:
            'Zero sour vinegar aftertaste. The whole fennel and kalonji masala is fragrant and generous.',
          verifiedPurchase: true,
          status: 'approved',
          helpfulCount: 6,
        },
        ...(nimbuVar
          ? [
              {
                productId: nimbuVar.productId,
                userId: sampleUser.id,
                authorName: 'Priya Verma, Jaipur',
                rating: 4,
                title: 'Light oil-free digestive lemon jar',
                comment:
                  'Love pairing a spoonful with khichdi at night. Very clean jaggery balance.',
                verifiedPurchase: true,
                status: 'pending',
                helpfulCount: 0,
              },
            ]
          : []),
      ]);
    }
  }

  // Seed 1 isolated order for Customer 2 (rohan.sharma@ranaaachar.in) for ownership isolation verification
  if (secondCustomer) {
    const [existsRohanOrd] = await db
      .select({ id: orders.id })
      .from(orders)
      .where(eq(orders.orderNumber, 'RA-2026-3001'));
    if (!existsRohanOrd) {
      const allVars = await db.select().from(productVariants);
      const anyVar = allVars[0];
      if (anyVar) {
        const [rohanOrd] = await db
          .insert(orders)
          .values({
            orderNumber: 'RA-2026-3001',
            userId: secondCustomer.id,
            customerName: secondCustomer.name,
            customerEmail: secondCustomer.email,
            customerPhone: secondCustomer.phone || '9811122334',
            shippingAddress: {
              fullName: 'Rohan Sharma',
              phone: '9811122334',
              line1: 'B-18, Hauz Khas Enclave',
              city: 'New Delhi',
              state: 'Delhi',
              pincode: '110016',
              country: 'India',
            },
            shippingMethod: 'standard',
            paymentMethod: 'razorpay',
            paymentStatus: 'paid',
            orderStatus: 'delivered',
            subtotal: anyVar.price,
            discountAmount: 0,
            gstAmount: Math.round(anyVar.price - anyVar.price / 1.12),
            shippingFee: 0,
            codFee: 0,
            totalAmount: anyVar.price,
            trackingNumber: 'SR-DEL-550119',
            courierName: 'Delhivery Express',
            timeline: [
              {
                status: 'placed',
                title: 'Order Placed',
                description: 'Confirmed and scheduled for dispatch.',
                timestamp: new Date(Date.now() - 86400000 * 6).toISOString(),
              },
              {
                status: 'delivered',
                title: 'Delivered',
                description: 'Delivered in Hauz Khas, New Delhi.',
                timestamp: new Date(Date.now() - 86400000 * 2).toISOString(),
              },
            ],
          })
          .returning();

        await db.insert(orderItems).values({
          orderId: rohanOrd.id,
          productId: anyVar.productId,
          variantId: anyVar.id,
          productName: 'Rajasthani Kacchi Kairi Aam Achar',
          variantLabel: anyVar.weightLabel,
          sku: anyVar.sku,
          quantity: 1,
          unitPrice: anyVar.price,
          totalPrice: anyVar.price,
        });
      }
    }
  }

  // 11. Phase 7 backfill: HSN codes on chutneys/murabba, GST invoice numbers, payments, and orderStatusHistory
  if (catBySlug['chutneys-murabba']) {
    await db
      .update(products)
      .set({ hsnCode: '20079990' })
      .where(eq(products.categoryId, catBySlug['chutneys-murabba']));
  }

  const allSeedOrders = await db.select().from(orders);
  let maxSeq = 0;
  for (const ord of allSeedOrders) {
    const existingMatch = ord.invoiceNumber?.match(/(\d+)$/);
    if (existingMatch) {
      maxSeq = Math.max(maxSeq, Number(existingMatch[1]));
    }
  }

  for (const ord of allSeedOrders) {
    const netMerch = Math.max(0, ord.subtotal - ord.discountAmount);
    const destState = (ord.shippingAddress?.state || '').trim().toLowerCase();
    const isIntra = destState === 'rajasthan';
    const gst = ord.gstAmount || Math.round(netMerch - netMerch / 1.12);
    const taxable = Math.max(0, netMerch - gst);
    const cgst = isIntra ? Math.floor(gst / 2) : 0;
    const sgst = isIntra ? gst - cgst : 0;
    const igst = isIntra ? 0 : gst;

    const patch: Record<string, unknown> = {};
    if (!ord.invoiceNumber && ord.orderStatus !== 'cancelled' && ord.orderStatus !== 'pending_payment') {
      maxSeq += 1;
      patch.invoiceNumber = `RA/26-27/${String(maxSeq).padStart(5, '0')}`;
      patch.invoiceGeneratedAt = ord.createdAt;
    }
    if (ord.taxableValue === 0 && taxable > 0) {
      patch.taxableValue = taxable;
      patch.gstAmount = gst;
      patch.cgstAmount = cgst;
      patch.sgstAmount = sgst;
      patch.igstAmount = igst;
      patch.isIntraState = isIntra;
    }
    if (!ord.estimatedDeliveryDate) {
      patch.estimatedDeliveryDate = new Date(ord.createdAt.getTime() + 4 * 86400000);
    }
    if (ord.orderStatus === 'delivered' && !ord.deliveredAt) {
      patch.deliveredAt = new Date(ord.createdAt.getTime() + 3 * 86400000);
    }
    if (Object.keys(patch).length > 0) {
      await db.update(orders).set(patch).where(eq(orders.id, ord.id));
    }

    // Backfill order_items GST/HSN if zero
    const itemsRows = await db.select().from(orderItems).where(eq(orderItems.orderId, ord.id));
    for (const item of itemsRows) {
      if (item.taxableValue === 0 && item.totalPrice > 0) {
        const lineGst = Math.round(item.totalPrice - item.totalPrice / (1 + item.gstRate / 100));
        const lineTaxable = Math.max(0, item.totalPrice - lineGst);
        const lCgst = isIntra ? Math.floor(lineGst / 2) : 0;
        const lSgst = isIntra ? lineGst - lCgst : 0;
        const lIgst = isIntra ? 0 : lineGst;
        await db
          .update(orderItems)
          .set({
            mrp: item.mrp || item.unitPrice,
            taxableValue: lineTaxable,
            gstAmount: lineGst,
            cgstAmount: lCgst,
            sgstAmount: lSgst,
            igstAmount: lIgst,
          })
          .where(eq(orderItems.id, item.id));
      }
    }

    // Ensure payment record exists
    const existingPay = await db
      .select({ id: payments.id })
      .from(payments)
      .where(eq(payments.orderId, ord.id));
    if (existingPay.length === 0) {
      await db
        .insert(payments)
        .values({
          orderId: ord.id,
          provider: ord.paymentMethod === 'cod' ? 'cod' : 'razorpay',
          razorpayOrderId: ord.razorpayOrderId,
          razorpayPaymentId: ord.razorpayPaymentId,
          method: ord.paymentMethod === 'cod' ? 'cod' : 'upi',
          amountPaise: ord.totalAmount * 100,
          currency: 'INR',
          status:
            ord.paymentMethod === 'cod'
              ? ord.orderStatus === 'delivered'
                ? 'cod_collected'
                : 'cod_pending'
              : ord.paymentStatus,
          verifiedAt: ord.paymentStatus === 'paid' ? ord.createdAt : null,
        })
        .onConflictDoNothing();
    }

    // Ensure order_status_history rows exist
    const existingHist = await db
      .select({ id: orderStatusHistory.id })
      .from(orderStatusHistory)
      .where(eq(orderStatusHistory.orderId, ord.id));
    if (existingHist.length === 0) {
      const timelineEntries = Array.isArray(ord.timeline) ? ord.timeline : [];
      if (timelineEntries.length > 0) {
        for (let i = 0; i < timelineEntries.length; i++) {
          const ev = timelineEntries[i];
          await db.insert(orderStatusHistory).values({
            orderId: ord.id,
            fromStatus: i === 0 ? null : timelineEntries[i - 1].status,
            toStatus: ev.status,
            actorType: 'system',
            actorLabel: 'Jaipur Kitchen',
            note: ev.description || ev.title,
            createdAt: ev.timestamp ? new Date(ev.timestamp) : ord.createdAt,
          });
        }
      } else {
        await db.insert(orderStatusHistory).values({
          orderId: ord.id,
          fromStatus: null,
          toStatus: ord.orderStatus,
          actorType: 'system',
          actorLabel: 'System',
          note: 'Initial order recorded',
          createdAt: ord.createdAt,
        });
      }
    }
  }

  // Upsert invoice sequence for FY 26-27
  if (maxSeq > 0) {
    await db
      .insert(invoiceSequences)
      .values({ financialYear: '26-27', lastSequence: maxSeq })
      .onConflictDoUpdate({
        target: invoiceSequences.financialYear,
        set: { lastSequence: maxSeq, updatedAt: new Date() },
      });
  }

  await runPhase8SeedEnhancements();
  await runPhase9SeedEnhancements();
}
