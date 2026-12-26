import { createIsomorphicFn } from "@tanstack/react-start";
import { getRequestUrl } from "@tanstack/react-start/server";

/** Origem pública do site, necessária para links absolutos (WhatsApp, Open Graph, sitemap). */
export const getOrigin = createIsomorphicFn()
  .server(() => {
    const url = getRequestUrl({ xForwardedHost: true, xForwardedProto: true });
    return url.origin;
  })
  .client(() => window.location.origin);
