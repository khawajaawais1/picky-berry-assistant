const fs = require('node:fs');

/**
 * The app's dynamic config: `app.json` as written, plus the one value that cannot live there.
 *
 * Android push (FCM) needs the Firebase project's `google-services.json` at build time. It is kept
 * out of git (`.gitignore`): EAS hands it to the build as the file variable `GOOGLE_SERVICES_JSON`,
 * and a build on this machine reads `./google-services.json` when it is there. Without either, the
 * key is left out and the build has no FCM: the app then says this phone cannot be registered
 * (ADR-067).
 */
module.exports = ({ config }) => {
  // Expo and EAS resolve the config from the app's own folder.
  const local = './google-services.json';
  const envFile = process.env.GOOGLE_SERVICES_JSON || undefined;
  const googleServicesFile = envFile ?? (fs.existsSync(local) ? local : undefined);

  if (googleServicesFile === undefined) {
    if (!config.android || !('googleServicesFile' in config.android)) {
      return config;
    }
    const { googleServicesFile: _omitted, ...android } = config.android;
    return { ...config, android };
  }

  return { ...config, android: { ...config.android, googleServicesFile } };
};
