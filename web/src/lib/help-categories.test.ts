import { describe, expect, it } from 'vitest';
import * as api from '../../../api/src/knowledge-base/help-center/categories';
import * as web from './help-categories';

/** The admin form offers, and the help centre orders by, exactly the categories the API accepts. */
describe('help centre categories: same closed list on both sides', () => {
  it('lists the same categories, in the same order', () => {
    expect([...web.HELP_CATEGORIES]).toEqual([...api.HELP_CATEGORIES]);
  });
});
