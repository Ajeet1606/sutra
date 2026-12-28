import type { Metadata } from "next";
import { pages } from "@/lib/seo";

export const metadata: Metadata = {
  title: pages.note.title,
  description: pages.note.description,
  robots: {
    index: false,
    follow: false,
  },
};

export default function NoteDetailLayout({ children }: { children: React.ReactNode }) {
  return children;
}
