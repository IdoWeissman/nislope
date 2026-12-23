package app.nislope.playupdates

import android.content.Context
import com.google.android.play.core.appupdate.AppUpdateManagerFactory
import com.google.android.play.core.install.model.UpdateAvailability
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * `PlayUpdates` in JavaScript (src/lib/playUpdates.ts): asks Google Play on this phone whether it
 * has a newer build of the app for this account.
 */
class PlayUpdatesModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("PlayUpdates")

    // The newer build's versionCode, or null when this one is the newest. Rejects when Play can't
    // say: no Play Store, no connection, or a build that Play didn't install.
    AsyncFunction("availableBuild") { promise: Promise ->
      AppUpdateManagerFactory.create(context).appUpdateInfo
        .addOnSuccessListener { info ->
          val newer = info.updateAvailability() == UpdateAvailability.UPDATE_AVAILABLE
          promise.resolve(if (newer) info.availableVersionCode() else null)
        }
        .addOnFailureListener { e -> promise.reject("ERR_PLAY_UPDATES", e.message, e) }
    }
  }
}
