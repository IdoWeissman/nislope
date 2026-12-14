/**
 * How over-the-air updates are matched to store builds (runtimeVersion policy "fingerprint",
 * apps/mobile/README.md → "Updates"). The fingerprint hashes the native setup, including the app
 * config. The Google Maps key is part of that config but changes nothing an update depends on, and
 * only the EAS build has it, so it's left out: the fingerprint is then the same on EAS, in CI and
 * on your PC for the same commit.
 * @type {import('@expo/fingerprint').Config}
 */
const config = {
  fileHookTransform(source, chunk) {
    if (source.type !== 'contents' || source.id !== 'expoConfig' || typeof chunk !== 'string')
      return chunk;
    return chunk.replace(/"androidGoogleMapsApiKey":"[^"]*",?/, '');
  },
};

module.exports = config;
