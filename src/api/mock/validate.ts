// Mimics the backend's 422 responses (docs/API.md "Validation errors") so the inline-error path can be exercised.
// These are NOT client rules; the real rules live on the server.
import { ApiError } from '../http';

type Rule = 'required' | 'email' | 'numeric' | `min:${number}` | `unique:${string}`;

export function validate(input: Record<string, unknown>, rules: Record<string, Rule[]>, taken: Record<string, string[]> = {}) {
  const errors: Record<string, string> = {};
  for (const [field, list] of Object.entries(rules)) {
    const v = input[field];
    const s = v === undefined || v === null ? '' : String(v).trim();
    const name = field.replace(/_/g, ' ');
    for (const rule of list) {
      if (rule === 'required' && !s) errors[field] = `The ${name} field is required.`;
      else if (!s) continue;
      else if (rule === 'numeric' && !/^-?\d+(\.\d+)?$/.test(s)) errors[field] = `The ${name} field must be a number.`;
      else if (rule === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s)) errors[field] = `The ${name} field must be a valid email address.`;
      else if (rule.startsWith('min:') && s.length < Number(rule.slice(4))) errors[field] = `The ${name} field must be at least ${rule.slice(4)} characters.`;
      else if (rule.startsWith('unique:') && (taken[field] ?? []).includes(s.toLowerCase())) errors[field] = `The ${name} has already been taken.`;
      if (errors[field]) break;
    }
  }
  if (Object.keys(errors).length) {
    const first = Object.values(errors)[0];
    const more = Object.keys(errors).length - 1;
    throw new ApiError(422, more ? `${first} (and ${more} more error${more > 1 ? 's' : ''})` : first, errors);
  }
}
