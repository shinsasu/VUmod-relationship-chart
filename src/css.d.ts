/** CSS files are bundled as plain text by esbuild's `text` loader (scripts/build.mjs). */
declare module '*.css' {
  const text: string
  export default text
}
