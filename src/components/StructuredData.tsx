import {
  SITE_AUTHOR,
  SITE_AUTHOR_URL,
  SITE_FAQS,
  SITE_NAME,
  SITE_URL,
  pages,
} from "@/lib/seo";

export function StructuredData() {
  const webAppSchema = {
    "@context": "https://schema.org",
    "@type": "WebApplication",
    name: SITE_NAME,
    url: `${SITE_URL}/`,
    image: `${SITE_URL}/opengraph-image`,
    description: pages.home.description,
    applicationCategory: "ProductivityApplication",
    operatingSystem: "Any",
    browserRequirements: "Requires a modern browser with JavaScript and IndexedDB support.",
    isAccessibleForFree: true,
    author: {
      "@type": "Person",
      name: SITE_AUTHOR,
      url: SITE_AUTHOR_URL,
    },
    creator: {
      "@type": "Person",
      name: SITE_AUTHOR,
      url: SITE_AUTHOR_URL,
    },
    offers: {
      "@type": "Offer",
      price: "0",
      priceCurrency: "USD",
    },
    inLanguage: [
      "en-IN",
      "hi-IN",
      "bn-IN",
      "ta-IN",
      "te-IN",
      "kn-IN",
      "ml-IN",
      "mr-IN",
      "gu-IN",
      "od-IN",
      "pa-IN",
    ],
    featureList: [
      "Voice capture in English, Hindi, Hinglish, and 22 Indian languages with Sarvam Dictate",
      "AI cleanup removing filler words and self-corrections with Sarvam 105B",
      "Handwritten note OCR and 1-line product or medicine label distillation with Sarvam Document AI",
      "Automatic 3-tier memory lifecycle (ephemeral, episodic, evergreen) via Sarvam Prism",
      "Local-first private IndexedDB storage with zero login required",
      "Smart date and time reminder extraction with Web Push and Google Calendar / .ics export",
      "Streaming Ask Your Notes Q&A with clickable inline citations",
      "Time-aware spoken task brief in 11 Indian languages plus Hinglish via Sarvam Bulbul TTS",
      "Installable Progressive Web App with quick-capture shortcuts",
    ],
  };

  const faqSchema = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: SITE_FAQS.map((item) => ({
      "@type": "Question",
      name: item.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: item.answer,
      },
    })),
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(webAppSchema) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqSchema) }}
      />
    </>
  );
}
