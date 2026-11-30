import localFont from "next/font/local";

/** Display serif for the student impact package (v9) headings. Imported only by that package, so
 * the 36KB woff2 is not downloaded on other dashboard pages. */
export const fraunces = localFont({
  src: "./fraunces-latin-wght-normal.woff2",
  display: "swap",
  weight: "100 900",
  variable: "--font-fraunces",
  fallback: ["Georgia", "Times New Roman", "serif"],
  preload: false,
});
