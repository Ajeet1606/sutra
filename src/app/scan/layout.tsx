import type { Metadata } from "next";
import { pages } from "@/lib/seo";

export const metadata: Metadata = {
  title: pages.scan.title,
  description: pages.scan.description,
  alternates: { canonical: pages.scan.path },
  openGraph: {
    title: pages.scan.title,
    description: pages.scan.description,
    url: pages.scan.path,
  },
};

export default function ScanLayout({ children }: { children: React.ReactNode }) {
  return children;
}
