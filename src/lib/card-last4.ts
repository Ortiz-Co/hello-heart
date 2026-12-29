export function isValidCardLast4(value: string): boolean {
  return value === "" || /^[0-9]{4}$/.test(value);
}