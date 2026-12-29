const appJson = require('./app.json');

module.exports = ({ config }) => {
  const base = appJson.expo;
  const webBaseUrl = process.env.EXPO_PUBLIC_WEB_BASE_URL;
  return {
    ...base,
    experiments: {
      ...base.experiments,
      ...(webBaseUrl ? { baseUrl: webBaseUrl } : {}),
    },
  };
};
