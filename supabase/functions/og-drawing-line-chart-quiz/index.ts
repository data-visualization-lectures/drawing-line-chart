// Supabase Edge Function: OGP対応クイズ共有ページ
// SNSクローラーにはOGPメタタグを返し、人間のユーザーには302リダイレクトする
//
// デプロイ: supabase functions deploy og-drawing-line-chart-quiz --no-verify-jwt

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import {
  escapeToAsciiHtml,
  isBotUserAgent,
  readUuidSearchParam,
} from "../_shared/og.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
// SUPABASE_PUBLISHABLE_KEYS is a JSON object keyed by key name. The legacy
// anon key stops working once legacy API keys are disabled.
function publishableKey(): string {
  const keys = JSON.parse(Deno.env.get("SUPABASE_PUBLISHABLE_KEYS") ?? "{}");
  return keys.default ?? Object.values(keys)[0] ??
    Deno.env.get("SUPABASE_ANON_KEY")!;
}
const DEPLOY_ORIGIN = "https://drawing-line-chart.dataviz.jp";
const DEFAULT_OG_IMAGE =
  "https://interactive-chart-builder.dataviz.jp/images/og-default.png";

const supabase = createClient(SUPABASE_URL, publishableKey());

async function resolveOgImageUrl(id: string) {
  const encodedId = encodeURIComponent(id);
  const quizOgImage =
    `${SUPABASE_URL}/storage/v1/object/public/quiz-og-images/quiz/${encodedId}.png`;

  try {
    const response = await fetch(quizOgImage, { method: "HEAD" });
    if (response.ok) return quizOgImage;
  } catch (_error) {
    // Fall through to the default image when storage probing fails.
  }

  return DEFAULT_OG_IMAGE;
}

Deno.serve(async (req) => {
  const url = new URL(req.url);
  const id = readUuidSearchParam(url);

  if (!id) {
    return new Response("Invalid or missing id parameter", { status: 400 });
  }

  const shareUrl = `${DEPLOY_ORIGIN}/quiz.html?id=${encodeURIComponent(id)}`;

  if (!isBotUserAgent(req)) {
    return new Response(null, {
      status: 302,
      headers: {
        "Location": shareUrl,
        "Cache-Control": "public, max-age=60, s-maxage=300",
        "Vary": "User-Agent",
      },
    });
  }

  const { data: quiz } = await supabase
    .from("quiz_quizzes")
    .select("title")
    .eq("id", id)
    .single();

  const ogTitle = escapeToAsciiHtml(
    quiz?.title ||
      "\u63cf\u3044\u3066\u7b54\u3048\u308b\u6298\u308c\u7dda\u30b0\u30e9\u30d5",
  );
  const ogDesc = escapeToAsciiHtml(
    "\u6298\u308c\u7dda\u30b0\u30e9\u30d5\u3092\u4e88\u60f3\u3057\u3066\u307f\u3088\u3046",
  );
  const siteName = escapeToAsciiHtml(
    "\u63cf\u3044\u3066\u7b54\u3048\u308b\u6298\u308c\u7dda\u30b0\u30e9\u30d5",
  );
  const escapedShareUrl = escapeToAsciiHtml(shareUrl);
  const ogImage = await resolveOgImageUrl(id);
  const escapedOgImage = escapeToAsciiHtml(ogImage);

  const html = `<!DOCTYPE html>
<html lang="ja">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta property="og:type" content="website">
<meta property="og:title" content="${ogTitle}">
<meta property="og:description" content="${ogDesc}">
<meta property="og:site_name" content="${siteName}">
<meta property="og:url" content="${escapedShareUrl}">
<meta property="og:image" content="${escapedOgImage}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${ogTitle}">
<meta name="twitter:description" content="${ogDesc}">
<meta name="twitter:image" content="${escapedOgImage}">
<link rel="canonical" href="${escapedShareUrl}">
<title>${ogTitle}</title>
</head>
<body style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;padding:24px;line-height:1.5;color:#111827;">
<p>Redirecting to the quiz...</p>
<p><a href="${escapedShareUrl}">Open the quiz</a></p>
</body>
</html>`;

  return new Response(html, {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "public, max-age=60, s-maxage=300",
      "Vary": "User-Agent",
    },
  });
});
