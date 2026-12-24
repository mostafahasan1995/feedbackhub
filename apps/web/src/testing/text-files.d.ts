// Files that a test imports as text, with `with { loader: 'text' }`.
declare module '*.css' {
  const text: string;
  export default text;
}
declare module '*.html' {
  const text: string;
  export default text;
}
declare module '*.js' {
  const text: string;
  export default text;
}
