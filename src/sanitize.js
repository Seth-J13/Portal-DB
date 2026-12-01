import { httpError } from './errors.js';

const CONTROL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u202A-\u202E\u2066-\u2069]/;
const MARKUP = /[<>]/;
const INT_MAX = 2147483647;

function maxLength(attr) {
  const length = attr.type?.options?.length;
  if (Number.isInteger(length) && length > 0) return length;
  if (attr.type?.key === 'TEXT') return 20000;
  return 255;
}

function sanitizeString(name, attr, value) {
  if (value === null || value === undefined || value === '') {
    if (attr.allowNull) return null;
    throw httpError(400, `${name} is required`);
  }
  if (typeof value !== 'string' && typeof value !== 'number' && typeof value !== 'boolean') {
    throw httpError(400, `${name} must be text`);
  }

  const text = String(value).trim();
  const allowBreaks = attr.type?.key === 'TEXT';
  const blocked = allowBreaks ? text.replace(/[\r\n\t]/g, '') : text;
  if (CONTROL.test(blocked) || MARKUP.test(text)) {
    throw httpError(400, `${name} contains characters that are not allowed`);
  }
  // Quotes, semicolons, and SQL words stay in the text. Reads and writes bind
  // this string as a value, so it is never executed as a query.
  if (text.length > maxLength(attr)) {
    throw httpError(400, `${name} is too long`);
  }
  if (name === 'wiki_url') {
    let url;
    try {
      url = new URL(text);
    } catch {
      throw httpError(400, `${name} must be an http or https URL`);
    }
    if (url.protocol !== 'http:' && url.protocol !== 'https:') {
      throw httpError(400, `${name} must be an http or https URL`);
    }
    return url.href;
  }
  return text;
}

function sanitizeInteger(name, attr, value) {
  if (value === null || value === undefined || value === '') {
    if (attr.allowNull) return null;
    throw httpError(400, `${name} is required`);
  }
  if (typeof value === 'boolean' || typeof value === 'object') {
    throw httpError(400, `${name} must be a whole number`);
  }
  const text = typeof value === 'number' ? String(value) : String(value).trim();
  if (!/^\d+$/.test(text)) {
    throw httpError(400, `${name} must be a whole number`);
  }
  const number = Number(text);
  if (!Number.isSafeInteger(number) || number > INT_MAX) {
    throw httpError(400, `${name} must be a whole number`);
  }
  return number;
}

function sanitizeBoolean(name, value) {
  if (value === true || value === false) return value;
  if (value === 1 || value === '1' || value === 'true') return true;
  if (value === 0 || value === '0' || value === 'false') return false;
  throw httpError(400, `${name} must be true or false`);
}

export function sanitizeValue(name, attr, value) {
  const key = attr.type?.key;
  if (key === 'INTEGER') return sanitizeInteger(name, attr, value);
  if (key === 'BOOLEAN') return sanitizeBoolean(name, value);
  if (key === 'STRING' || key === 'CHAR' || key === 'TEXT') return sanitizeString(name, attr, value);
  throw httpError(400, `${name} cannot be set`);
}

export function sanitizeRecord(model, data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw httpError(400, 'JSON object body is required');
  }

  const clean = {};
  for (const [name, attr] of Object.entries(model.rawAttributes)) {
    if (!Object.hasOwn(data, name)) continue;
    clean[name] = sanitizeValue(name, attr, data[name]);
  }
  return clean;
}
