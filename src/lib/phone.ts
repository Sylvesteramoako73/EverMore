/**
 * Phone numbers for hosts. Safe on the client and the server.
 *
 * Ghana numbers are accepted in every way people type them (024 123 4567, 24 123 4567, 233241234567,
 * +233 24 123 4567) and stored as +233XXXXXXXXX. Numbers from other countries must start with + and
 * their country code, so a host abroad can still sign up.
 */

/** A Ghana mobile or fixed number: 9 digits after the country code, starting 2, 3 or 5. */
const GHANA_LOCAL = /^[235]\d{8}$/;

export function normalizePhone(input: string | null | undefined): string | null {
  if (!input) return null;
  const raw = input.trim();
  if (!raw) return null;
  const hasPlus = raw.startsWith("+") || raw.startsWith("00");
  let digits = raw.replace(/\D/g, "");
  if (raw.startsWith("00")) digits = digits.slice(2);

  // Ghana, written with the country code.
  if (digits.startsWith("233")) {
    let local = digits.slice(3);
    if (local.startsWith("0")) local = local.slice(1); // +233 024 ... written with the extra 0
    return GHANA_LOCAL.test(local) ? `+233${local}` : null;
  }
  // Another country: needs the + so it isn't mistaken for a short Ghana number.
  if (hasPlus) return digits.length >= 8 && digits.length <= 15 ? `+${digits}` : null;
  // Ghana, written locally.
  const local = digits.startsWith("0") ? digits.slice(1) : digits;
  return GHANA_LOCAL.test(local) ? `+233${local}` : null;
}

export const PHONE_ERROR = "Enter a valid phone number, like 024 123 4567. For a number outside Ghana, start with + and the country code.";

/** +233241234567 → 024 123 4567. Other countries are shown as stored. */
export function formatPhone(phone: string | null | undefined): string {
  if (!phone) return "";
  const n = normalizePhone(phone);
  if (n?.startsWith("+233")) {
    const l = n.slice(4);
    return `0${l.slice(0, 2)} ${l.slice(2, 5)} ${l.slice(5)}`;
  }
  return n ?? phone.trim();
}
