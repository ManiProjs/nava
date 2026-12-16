const { withEntitlementsPlist, withInfoPlist } = require("expo/config-plugins");

/** Adds the CarPlay scene and audio entitlement. Apple must grant the entitlement before a device build will sign. */
module.exports = (config) => {
  config = withEntitlementsPlist(config, (c) => {
    c.modResults["com.apple.developer.carplay-audio"] = true;
    return c;
  });
  return withInfoPlist(config, (c) => {
    const manifest = (c.modResults.UIApplicationSceneManifest ??= { UISceneConfigurations: {} });
    manifest.UIApplicationSupportsMultipleScenes = true;
    manifest.UISceneConfigurations.CPTemplateApplicationSceneSessionRoleApplication = [
      { UISceneConfigurationName: "CarPlay", UISceneClassName: "CPTemplateApplicationScene", UISceneDelegateClassName: "NavaCarPlaySceneDelegate" },
    ];
    return c;
  });
};
