export default defineEventHandler(async (event) => {
  if (event.method !== "GET" && event.method !== "HEAD") {
    return;
  }

  const url = getRequestURL(event);

  if (!url.pathname.endsWith("/") || url.pathname === "/" || url.pathname.startsWith("/_")) {
    return;
  }

  const path = url.pathname.replace(/\/+$/u, "").replace(/^\/+/u, "/") || "/";

  await sendRedirect(event, `${path}${url.search}`, 301);
});
