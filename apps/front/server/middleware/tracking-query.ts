const TRACKING_PARAM = "from";

export default defineEventHandler(async (event) => {
  if (event.method !== "GET" && event.method !== "HEAD") {
    return;
  }

  const url = getRequestURL(event);

  if (!url.searchParams.has(TRACKING_PARAM)) {
    return;
  }

  url.searchParams.delete(TRACKING_PARAM);

  await sendRedirect(event, `${url.pathname}${url.search}`, 301);
});
