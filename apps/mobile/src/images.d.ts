/** Images are bundled by Metro; an import gives what `<Image source>` takes. */
declare module '*.png' {
  const source: number;
  export default source;
}
