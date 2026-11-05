// Small helpers shared by the landing pages of the library. Everything is plain markup + `.hx-*` classes.

export const field = (label: string, type: 'email' | 'password' | 'text', placeholder = '') =>
  `<label class="hx-field"><span>${label}</span><input type="${type}" placeholder="${placeholder}" required /></label>`;

export const submit = (label: string, block = true) => `<button type="submit" class="hx-btn${block ? ' hx-btn-block' : ''}">${label}</button>`;

export const foot = (items: string[]) => `<div class="hx-foot">${items.map((i) => `<a href="#">${i}</a>`).join('')}</div>`;

export const mark4 = '<span class="hx-mark4"><i></i><i></i><i></i><i></i></span>';
export const mark4Msft = '<span class="hx-mark4 msft"><i></i><i></i><i></i><i></i></span>';
