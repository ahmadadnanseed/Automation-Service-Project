// src/components/ProductImage.jsx
// -----------------------------------------------------------------------------
// Renders a product photo given its stored `image_url` (a relative backend
// path, an absolute URL, or a local blob:/data: preview).
//
// Why not a plain <img src={resolveImageUrl(url)}>? When the app is opened
// through the ngrok tunnel (see api.js), a real browser request without the
// "ngrok-skip-browser-warning" header gets intercepted by ngrok's free-tier
// interstitial page instead of reaching the backend — and a plain <img> tag
// has no way to attach that header. apiFetch already sends it for JSON calls,
// so this component fetches the image bytes the same way and hands the
// browser a blob: URL instead, which sidesteps the interstitial entirely
// (and works identically on localhost or any other host).
// -----------------------------------------------------------------------------

import { useEffect, useState } from "react";
import { Wrench } from "lucide-react";
import { apiFetch, resolveImageUrl } from "../api";

export default function ProductImage({ src, alt, className, iconClassName = "h-8 w-8 text-slate-300" }) {
  const resolvedUrl = resolveImageUrl(src);
  // Local previews (just-picked file, camera capture) are already
  // browser-local blob:/data: URLs — no fetch needed, no ngrok involved.
  const isLocalPreview = resolvedUrl ? /^(blob:|data:)/.test(resolvedUrl) : false;

  const [fetchedUrl, setFetchedUrl] = useState(null);
  const [failed, setFailed] = useState(false);

  // Reset during render when the target URL changes, rather than in an
  // effect — see https://react.dev/learn/you-might-not-need-an-effect.
  const [trackedUrl, setTrackedUrl] = useState(resolvedUrl);
  if (resolvedUrl !== trackedUrl) {
    setTrackedUrl(resolvedUrl);
    setFetchedUrl(null);
    setFailed(false);
  }

  useEffect(() => {
    if (!resolvedUrl || isLocalPreview) return undefined;

    let isCancelled = false;
    let localObjectUrl = null;

    apiFetch(resolvedUrl)
      .then((response) => {
        if (!response.ok) throw new Error(`Image request failed with status ${response.status}`);
        return response.blob();
      })
      .then((blob) => {
        if (isCancelled) return;
        localObjectUrl = URL.createObjectURL(blob);
        setFetchedUrl(localObjectUrl);
      })
      .catch(() => {
        if (!isCancelled) setFailed(true);
      });

    return () => {
      isCancelled = true;
      if (localObjectUrl) URL.revokeObjectURL(localObjectUrl);
    };
  }, [resolvedUrl, isLocalPreview]);

  const displaySrc = isLocalPreview ? resolvedUrl : fetchedUrl;

  if (!resolvedUrl || failed || !displaySrc) {
    return <Wrench className={iconClassName} />;
  }

  return (
    <img
      src={displaySrc}
      alt={alt}
      className={className}
      onError={() => setFailed(true)}
    />
  );
}
