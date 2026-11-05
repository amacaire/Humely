import { SetMetadata } from '@nestjs/common';
import type { ProductModule } from './product-modules-list';

export { PRODUCT_MODULES, type ProductModule } from './product-modules-list';

export const MODULE_KEY = 'requiredModule';

/** Declares which product module an endpoint belongs to. Checked by ModuleGuard on every request, so a module locked mid-session stops working immediately. */
export const RequireModule = (module: ProductModule) => SetMetadata(MODULE_KEY, module);
