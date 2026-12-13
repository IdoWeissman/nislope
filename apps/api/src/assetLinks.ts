/**
 * Android App Links: /.well-known/assetlinks.json tells Android which apps may open this site's
 * links themselves (the phone app opens invite links, /join/:token, and reset links,
 * /reset-password/:token). Each app is listed with the SHA-256 fingerprints of the certificates
 * its installs are signed with. Fingerprints are public, not secrets: anyone can read them from an
 * installed app.
 *
 * - app.nislope: Play Console → Test and release → App integrity → App signing → "App signing key
 *   certificate" SHA-256 (what Play-installed copies are signed with).
 * - app.nislope.dev (development and preview builds): the EAS keystore for that package,
 *   expo.dev → Nislope → Credentials → Android → app.nislope.dev, SHA-256.
 */
export const ANDROID_APPS: { packageName: string; fingerprints: string[] }[] = [
  {
    packageName: 'app.nislope',
    fingerprints: [
      '3F:CD:20:12:1A:9E:B9:6C:2F:07:14:77:AC:87:84:63:03:75:34:80:B6:02:DB:57:FF:DE:B1:08:6E:96:14:2F',
    ],
  },
  {
    packageName: 'app.nislope.dev',
    fingerprints: [
      '55:1E:6E:60:5C:02:AF:42:8F:58:B6:D8:97:92:A6:17:9F:A6:03:67:04:E4:25:81:F2:56:83:48:C2:23:F3:F3',
    ],
  },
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
