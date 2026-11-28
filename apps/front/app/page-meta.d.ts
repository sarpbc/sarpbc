import "#app";

declare module "#app" {
  interface PageMeta {
    /** The page body is editorial content, which exists in the content locales only. */
    editorial?: boolean;
  }
}
