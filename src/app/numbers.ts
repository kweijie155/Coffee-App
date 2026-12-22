// Numbers as K types them. An empty field means "not known" (null), never 0,
// and a comma works as the decimal point. Text that isn't a number gives NaN,
// which fails every check below.
export function readNumber(text: string): number | null {
  const t = text.trim().replace(',', '.');
  if (t === '') return null;
  return /^\d+(\.\d+)?$|^\.\d+$/.test(t) ? Number(t) : NaN;
}

export const isAbove = (n: number | null, min: number): n is number => n !== null && n > min;
