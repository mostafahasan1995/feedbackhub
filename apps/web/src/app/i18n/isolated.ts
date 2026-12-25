/**
 * A name inside an `<option>`, which cannot hold a `<bdi>`: the two characters around it keep the end
 * of "Export C++" at the end on a page in Arabic.
 */
export const isolated = (name: string): string => `\u2068${name}\u2069`;
