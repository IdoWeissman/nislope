/**
 * Android App Links: /.well-known/assetlinks.json tells Android which apps may open this site's
 * links themselves (the phone app opens invite links, /join/:token). Each app is listed with the
 * SHA-256 fingerprints of the certificates its installs are signed with. Fingerprints are public,
 * not secrets: anyone can read them from an installed app.
 *
 * - app.nislope: Play Console → Test and release → App integrity → App signing → "App signing key
 *   certificate" SHA-256 (what Play-installed copies are signed with).
 * - app.nislope.dev (development and preview builds): the EAS keystore for that package,
 *   expo.dev → Nislope → Credentials → Android → app.nislope.dev, SHA-256.
 */
const ANDROID_APPS: { packageName: string; fingerprints: string[] }[] = [
  { packageName: 'app.nislope', fingerprints: [] },
  { packageName: 'app.nislope.dev', fingerprints: [] },
];

export function assetLinks(apps = ANDROID_APPS) {
  return apps
    .filter((app) => app.fingerprints.length > 0)
    .map((app) => ({
      relation: ['delegate_permission/common.handle_all_urls'],
      target: {
        namespace: 'android_app',
        package_name: app.packageName,
        sha256_cert_fingerprints: app.fingerprints,
      },
    }));
}
