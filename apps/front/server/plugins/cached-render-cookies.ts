/**
 * Drops the cookies a cached render sets, such as the locale cookie of `@nuxtjs/i18n`.
 *
 * A cached render runs without the visitor's request headers and its HTML goes to every visitor,
 * so its cookies belong to nobody. Nitro also refuses to store a response that sets a cookie, which
 * would leave the cached route rules rendering every request. The browser sets its own locale
 * cookie during hydration.
 */
export default defineNitroPlugin((nitroApp) => {
  nitroApp.hooks.hook("render:response", (_response, { event }) => {
    if (event.context.cache !== undefined) {
      event.node.res.removeHeader("set-cookie");
    }
  });
});
