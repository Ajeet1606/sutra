import type { Metadata } from "next";
import { pages } from "@/lib/seo";

export const metadata: Metadata = {
  title: pages.settings.title,
  description: pages.settings.description,
  robots: {
    index: false,
    follow: true,
  },
};

export default function SettingsLayout({ children }: { children: React.ReactNode }) {
  return children;
}
