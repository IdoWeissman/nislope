package app.nislope.walletlistener

import android.content.ActivityNotFoundException
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.os.Build
import android.provider.Settings
import androidx.core.app.NotificationManagerCompat
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * `WalletListener` in JavaScript (src/lib/walletListener.ts): whether Android lets Nislope read
 * notifications, and a way to the page where it can be allowed.
 */
class WalletListenerModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("WalletListener")

    Function("isAccessGranted") {
      NotificationManagerCompat.getEnabledListenerPackages(context).contains(context.packageName)
    }

    Function("openAccessSettings") { openAccessSettings() }
  }

  private fun openAccessSettings() {
    val from = appContext.currentActivity ?: context
    if (openOwnSwitch(from)) return
    from.startActivity(
      Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    )
  }

  /** Android 11+ can open Nislope's own switch; some phones lack that page (then false). */
  private fun openOwnSwitch(from: Context): Boolean {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.R) return false
    val listener = ComponentName(context, WalletNotificationListener::class.java)
    val detail = Intent(Settings.ACTION_NOTIFICATION_LISTENER_DETAIL_SETTINGS)
      .putExtra(Settings.EXTRA_NOTIFICATION_LISTENER_COMPONENT_NAME, listener.flattenToString())
      .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    return try {
      from.startActivity(detail)
      true
    } catch (e: ActivityNotFoundException) {
      false
    }
  }
}
