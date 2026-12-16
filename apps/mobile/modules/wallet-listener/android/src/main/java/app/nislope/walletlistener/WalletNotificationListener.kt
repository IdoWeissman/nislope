package app.nislope.walletlistener

import android.app.Notification
import android.content.Intent
import android.os.Bundle
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import android.util.Log
import com.facebook.react.HeadlessJsTaskService

/** Google Wallet's package: the only app whose notifications are passed on. */
const val WALLET_PACKAGE = "com.google.android.apps.walletnfcrel"

/**
 * Android hands every posted notification to this service once Nislope has notification access.
 * It drops all but Google Wallet's and passes each of those (title, text, post time) to the
 * headless JavaScript task, which captures it with the app open or closed. Nothing is kept here
 * but the last text sent per notification key (an update that changes nothing isn't sent again).
 */
class WalletNotificationListener : NotificationListenerService() {
  /** The last text passed on per notification, so an update that changes nothing isn't sent twice. */
  private val lastSent = object : LinkedHashMap<String, String>() {
    override fun removeEldestEntry(eldest: MutableMap.MutableEntry<String, String>?) = size > 20
  }

  override fun onNotificationPosted(sbn: StatusBarNotification?) {
    if (sbn == null || sbn.packageName != WALLET_PACKAGE) return
    val notification = sbn.notification ?: return
    if (notification.flags and Notification.FLAG_GROUP_SUMMARY != 0) return
    val extras = notification.extras ?: return
    val title = extras.getCharSequence(Notification.EXTRA_TITLE)?.toString() ?: return
    val text = (extras.getCharSequence(Notification.EXTRA_TEXT)
      ?: extras.getCharSequence(Notification.EXTRA_BIG_TEXT))?.toString() ?: return
    val sent = "$title\n$text"
    if (lastSent[sbn.key] == sent) return
    lastSent[sbn.key] = sent

    val data = Bundle().apply {
      putString("title", title)
      putString("text", text)
      putDouble("postedAt", sbn.postTime.toDouble())
      // The same key when Wallet updates this notification: the update replaces its payment.
      putString("notificationKey", sbn.key)
    }
    try {
      startService(Intent(this, WalletHeadlessTaskService::class.java).putExtras(data))
      HeadlessJsTaskService.acquireWakeLockNow(this)
    } catch (e: RuntimeException) {
      // Android refused to start the task (IllegalStateException: background limits;
      // SecurityException: a missing permission): this payment is not captured.
      Log.w("NislopeWallet", "Couldn't start the capture task", e)
      lastSent.remove(sbn.key)
    }
  }
}
