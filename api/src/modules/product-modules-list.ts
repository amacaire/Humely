// The product module list now lives in the commercial catalogue (commercial/catalog.ts), the single source of truth for what a plan can include.
// Re-exported here so every existing import keeps working. Split from product-modules.ts (which also defines the `RequireModule` decorator and therefore
// imports `@nestjs/common`, an ESM-only build Jest cannot load): this file has no framework import, so anything that only needs the list/type stays Jest-testable.
export { PRODUCT_MODULES, type ProductModule } from '../commercial/catalog';
