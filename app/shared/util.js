export const cleanLoginId = s => s.trim().toLowerCase();
export const validLoginId = s => /^[a-z0-9._-]{3,30}$/.test(s);
export const khataKey = s => encodeURIComponent(s.trim().toUpperCase()).replace(/\./g, '%2E');
export const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
export class AppError extends Error { constructor(code) { super(code); this.code = code; } }
