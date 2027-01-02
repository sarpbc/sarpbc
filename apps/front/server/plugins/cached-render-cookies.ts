export default defineNitroPlugin((nitroApp) => {
  nitroApp.hooks.hook("render:response", (_response, { event }) => {
    if (event.context.cache !== undefined) {
      event.node.res.removeHeader("set-cookie");
    }
  });
});
