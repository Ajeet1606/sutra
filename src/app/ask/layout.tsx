import type { Metadata } from "next";
import { pages } from "@/lib/seo";

export const metadata: Metadata = {
  title: pages.ask.title,
  description: pages.ask.description,
  alternates: { canonical: pages.ask.path },
  openGraph: {
    title: pages.ask.title,
    description: pages.ask.description,
    url: pages.ask.path,
  },
};

export default function AskLayout({ children }: { children: React.ReactNode }) {
  return children;
}
