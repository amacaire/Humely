// Pure module (Jest-testable): class-validator errors → the API's 400 body. `message` keeps the historical joined string;
// `fields` adds, per property (dotted path for nested ones), its first message — so a form can show each error under its field.
import type { ValidationError } from 'class-validator';

export function flattenValidationErrors(errors: ValidationError[], parent = ''): { messages: string[]; fields: Record<string, string> } {
  const messages: string[] = [];
  const fields: Record<string, string> = {};
  for (const error of errors) {
    const path = parent ? `${parent}.${error.property}` : error.property;
    const own = Object.values(error.constraints ?? {});
    messages.push(...own);
    if (own.length > 0 && !(path in fields)) fields[path] = own[0];
    if (error.children?.length) {
      const nested = flattenValidationErrors(error.children, path);
      messages.push(...nested.messages);
      for (const [k, v] of Object.entries(nested.fields)) if (!(k in fields)) fields[k] = v;
    }
  }
  return { messages, fields };
}
