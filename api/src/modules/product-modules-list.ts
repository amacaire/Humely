// Split out of product-modules.ts (which also defines the `RequireModule` decorator and therefore
// imports `@nestjs/common`, an ESM-only build Jest cannot load — the same limitation this codebase
// already works around in reports/thresholds.ts, campaigns/campaign-funnel.ts, etc.). This file has
// zero imports, so anything that only needs the module list/type (like plan-modules.ts) can stay
// Jest-testable without pulling @nestjs/common in transitively.

export const PRODUCT_MODULES = ['SIMULATOR', 'TRAINING', 'RISK', 'SENTINEL'] as const;
export type ProductModule = (typeof PRODUCT_MODULES)[number];
