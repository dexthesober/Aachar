import { z } from 'zod';

export const PRODUCT_CSV_TEMPLATE_HEADER =
  'sku,name,nameHi,categorySlug,shortDesc,weightLabel,price,mrp,costPrice,stock,gstRate,hsnCode,spiceLevel,isOilFree,isJainFriendly';

export const PRODUCT_CSV_TEMPLATE_SAMPLE = `${PRODUCT_CSV_TEMPLATE_HEADER}
RA-KAI-500,Rajasthani Kacchi Kairi Aam Achar,राजस्थानी कच्ची कैरी आम का अचार,mango-pickles,Tangy sun-dried raw Ramkela mangoes cured in kacchi ghani mustard oil.,500g,449,525,215,34,12,20019000,3,false,true
RA-NEW-250,Marwari Hing Tenti Ker Pickle,मारवाड़ी हींग टेंटी केर अचार,regional-rajasthani,Wild desert ker berries cured with Mathania chilli & hing.,250g,299,350,145,28,12,20019000,4,false,true`;

export function parseCsvMatrix(csvText: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  const text = csvText.replace(/^\uFEFF/, '');
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell.trim());
      cell = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(cell.trim());
      if (row.some((c) => c.length > 0)) rows.push(row);
      row = [];
      cell = '';
      i++;
    } else if (ch === '\n' || ch === '\r') {
      row.push(cell.trim());
      if (row.some((c) => c.length > 0)) rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }
  row.push(cell.trim());
  if (row.some((c) => c.length > 0)) rows.push(row);
  return rows;
}

const csvProductRowSchema = z.object({
  sku: z.string().min(3, 'SKU must be at least 3 chars').max(40),
  name: z.string().min(2, 'Product name required').max(160),
  nameHi: z.string().max(160).optional().default('अचार'),
  categorySlug: z.string().min(1, 'Category slug required').default('mango-pickles'),
  shortDesc: z.string().min(5, 'Short description required').max(400),
  weightLabel: z.string().min(1).default('500g'),
  price: z.coerce.number().int().positive('Price must be > 0'),
  mrp: z.coerce.number().int().positive('MRP must be > 0'),
  costPrice: z.coerce.number().int().min(0).default(120),
  stock: z.coerce.number().int().min(0, 'Stock cannot be negative').default(25),
  gstRate: z.coerce.number().int().min(0).max(28).default(12),
  hsnCode: z.string().min(4).max(16).default('20019000'),
  spiceLevel: z.coerce.number().int().min(1).max(5).default(3),
  isOilFree: z
    .string()
    .optional()
    .transform((v) => v === 'true' || v === '1' || v === 'yes'),
  isJainFriendly: z
    .string()
    .optional()
    .transform((v) => v === 'true' || v === '1' || v === 'yes'),
});

export type ParsedCsvProductRow = z.infer<typeof csvProductRowSchema>;

export interface CsvImportValidationRow {
  rowNumber: number;
  sku: string;
  action: 'create' | 'update' | 'error';
  errors: string[];
  data?: ParsedCsvProductRow;
}

export function validateProductCsvBatch(
  csvText: string,
  existingSkus: Set<string>,
  validCategorySlugs: Set<string>,
  maxRows = 250
): {
  fatalError?: string;
  rows: CsvImportValidationRow[];
  summary: { total: number; toCreate: number; toUpdate: number; errors: number };
} {
  const matrix = parseCsvMatrix(csvText);
  if (matrix.length < 2) {
    return {
      fatalError: 'CSV must include a header row and at least one product row.',
      rows: [],
      summary: { total: 0, toCreate: 0, toUpdate: 0, errors: 0 },
    };
  }
  if (matrix.length - 1 > maxRows) {
    return {
      fatalError: `CSV exceeds maximum of ${maxRows} rows per upload.`,
      rows: [],
      summary: { total: 0, toCreate: 0, toUpdate: 0, errors: 0 },
    };
  }

  const headers = matrix[0].map((h) => h.trim());
  const rows: CsvImportValidationRow[] = [];
  let toCreate = 0;
  let toUpdate = 0;
  let errors = 0;

  for (let i = 1; i < matrix.length; i++) {
    const rawCells = matrix[i];
    const obj: Record<string, string> = {};
    headers.forEach((h, idx) => {
      if (h) obj[h] = rawCells[idx] ?? '';
    });

    const parsed = csvProductRowSchema.safeParse(obj);
    if (!parsed.success) {
      errors++;
      rows.push({
        rowNumber: i + 1,
        sku: String(obj.sku || ''),
        action: 'error',
        errors: parsed.error.issues.map((iss) => `${iss.path.join('.')}: ${iss.message}`),
      });
      continue;
    }

    const rowErrors: string[] = [];
    if (parsed.data.mrp < parsed.data.price) {
      rowErrors.push('MRP must be >= selling price.');
    }
    if (validCategorySlugs.size > 0 && !validCategorySlugs.has(parsed.data.categorySlug)) {
      rowErrors.push(`Unknown categorySlug "${parsed.data.categorySlug}".`);
    }

    if (rowErrors.length > 0) {
      errors++;
      rows.push({
        rowNumber: i + 1,
        sku: parsed.data.sku.toUpperCase(),
        action: 'error',
        errors: rowErrors,
      });
      continue;
    }

    const skuUpper = parsed.data.sku.toUpperCase().trim();
    const isUpdate = existingSkus.has(skuUpper);
    if (isUpdate) toUpdate++;
    else toCreate++;

    rows.push({
      rowNumber: i + 1,
      sku: skuUpper,
      action: isUpdate ? 'update' : 'create',
      errors: [],
      data: { ...parsed.data, sku: skuUpper },
    });
  }

  return {
    rows,
    summary: {
      total: rows.length,
      toCreate,
      toUpdate,
      errors,
    },
  };
}
