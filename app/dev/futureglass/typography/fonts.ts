// Inter, loaded for the typography lab only (the "Modern professional"
// direction). Applied via its CSS-variable class on the lab root; it does not
// touch the app's global Geist setup.
import { Inter } from "next/font/google";

export const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  display: "swap",
});
