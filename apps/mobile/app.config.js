/** app.json holds the settings. CarPlay is opt-in because signing fails until Apple grants the entitlement. */
module.exports = ({ config }) => process.env.NAVA_CARPLAY === "1"
  ? { ...config, plugins: [...config.plugins, "./plugins/with-carplay"] }
  : config;
