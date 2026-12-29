export type ExtractedPage = {
  title?: string;
  description?: string;
  text?: string;
  imageUrls: string[];
  ogType?: string;
};

function decodeEntities(value: string): string {
  return value
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, " ")
    .trim();
}

function metaContent(html: string, key: string): string | undefined {
  const propertyRe = new RegExp(
    `<meta[^>]+(?:property|name)=["']${key}["'][^>]*content=["']([^"']+)["'][^>]*>`,
    "i",
  );
  const contentFirstRe = new RegExp(
    `<meta[^>]+content=["']([^"']+)["'][^>]*(?:property|name)=["']${key}["'][^>]*>`,
    "i",
  );
  const match = propertyRe.exec(html) ?? contentFirstRe.exec(html);
  return match?.[1] ? decodeEntities(match[1]) : undefined;
}

export function extractPage(html: string): ExtractedPage {
  const title =
    metaContent(html, "og:title") ??
    metaContent(html, "twitter:title") ??
    (/<title[^>]*>([^<]+)<\/title>/i.exec(html)?.[1]
      ? decodeEntities(/<title[^>]*>([^<]+)<\/title>/i.exec(html)![1]!)
      : undefined);

  const description =
    metaContent(html, "og:description") ??
    metaContent(html, "description") ??
    metaContent(html, "twitter:description");

  const imageUrls = [
    metaContent(html, "og:image"),
    metaContent(html, "twitter:image"),
  ].filter((value): value is string => Boolean(value));

  const stripped = html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ");
  const paragraphs = [...stripped.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi)]
    .map((match) => decodeEntities(match[1]!.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ")))
    .filter((text) => text.length > 40);
  const text = paragraphs.slice(0, 8).join("\n\n") || undefined;

  return {
    title,
    description,
    text,
    imageUrls: [...new Set(imageUrls)],
    ogType: metaContent(html, "og:type"),
  };
}

export function looksLikeLoginWall(html: string, status: number): boolean {
  if (status === 401 || status === 403) return true;
  const sample = html.slice(0, 8000).toLowerCase();
  return (
    /登录|登入|log\s*in|sign\s*in|captcha|verify you are human|please enable javascript/.test(
      sample,
    ) && sample.length < 4000
  );
}

export function looksLikeAntiBot(html: string, status: number): boolean {
  if (status === 429) return true;
  const sample = html.slice(0, 4000).toLowerCase();
  return /access denied|unusual traffic|sorry, you have been blocked|cf-challenge/.test(
    sample,
  );
}
