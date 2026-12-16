package app.nislope.walletlistener

import android.content.Intent
import com.facebook.react.HeadlessJsTaskService
import com.facebook.react.bridge.Arguments
import com.facebook.react.jstasks.HeadlessJsTaskConfig

/** The JavaScript task's name: AppRegistry.registerHeadlessTask in index.ts (WALLET_NOTIFICATION_TASK). */
const val WALLET_NOTIFICATION_TASK = "NislopeWalletNotification"

/** Runs the capture task for one Wallet notification, starting JavaScript if the app is closed. */
class WalletHeadlessTaskService : HeadlessJsTaskService() {
  override fun getTaskConfig(intent: Intent?): HeadlessJsTaskConfig? {
    val extras = intent?.extras ?: return null
    return HeadlessJsTaskConfig(
      WALLET_NOTIFICATION_TASK,
      Arguments.fromBundle(extras),
      30_000,
      true,
    )
  }
}
