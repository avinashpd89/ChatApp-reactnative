package com.chatapp

import android.app.PictureInPictureParams
import android.content.Intent
import android.content.res.Configuration
import android.os.Build
import android.os.Bundle
import android.util.Rational
import android.view.KeyEvent
import android.view.WindowManager
import com.facebook.react.ReactActivity
import com.facebook.react.ReactActivityDelegate
import com.facebook.react.ReactApplication
import com.facebook.react.bridge.Arguments
import com.facebook.react.defaults.DefaultNewArchitectureEntryPoint.fabricEnabled
import com.facebook.react.defaults.DefaultReactActivityDelegate
import com.facebook.react.modules.core.DeviceEventManagerModule

class MainActivity : ReactActivity() {

  companion object {
    const val EXTRA_INCOMING_CALL_LAUNCH = "incoming_call_launch"
    const val EXTRA_CALL_ID = "call_caller_id"
    const val EXTRA_CALLER_NAME = "call_caller_name"
    const val EXTRA_CALL_TYPE = "call_type"
    const val EXTRA_CALL_ROOM_ID = "call_room_id"
    const val EXTRA_CALL_KIND = "call_kind"

    @Volatile
    var launchedForIncomingCall: Boolean = false

    @Volatile
    var pendingCallData: Map<String, String>? = null

    @Volatile
    var isCallActiveForPip: Boolean = false

    @Volatile
    var isVideoCallForPip: Boolean = false

    @Volatile
    var isActivityInForeground: Boolean = false

    @Volatile
    var lastResumedAtMs: Long = 0L
  }

  private fun buildPipParams(isVideo: Boolean, autoEnter: Boolean): PictureInPictureParams? {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return null
    val aspectRatio = if (isVideo) Rational(9, 16) else Rational(16, 9)
    val builder = PictureInPictureParams.Builder()
      .setAspectRatio(aspectRatio)
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
      builder.setAutoEnterEnabled(autoEnter)
    }
    return builder.build()
  }

  fun updatePipParams() {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
      runOnUiThread {
        try {
          val params = buildPipParams(isVideoCallForPip, isCallActiveForPip)
          if (params != null) {
            setPictureInPictureParams(params)
          }
        } catch (_: Exception) {}
      }
    }
  }

  fun enterPipMode(): Boolean {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return false
    return try {
      val params = buildPipParams(isVideoCallForPip, isCallActiveForPip) ?: return false
      enterPictureInPictureMode(params)
    } catch (_: Exception) {
      false
    }
  }

  override fun onUserLeaveHint() {
    super.onUserLeaveHint()
    if (isCallActiveForPip && Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      enterPipMode()
    }
  }

  private fun emitPipState(inPipOrFloating: Boolean) {
    try {
      val reactContext = (application as? ReactApplication)
        ?.reactHost
        ?.currentReactContext
      val payload = Arguments.createMap().apply {
        putBoolean("isInPictureInPictureMode", inPipOrFloating)
      }
      reactContext
        ?.getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
        ?.emit("onPictureInPictureModeChanged", payload)
    } catch (_: Exception) {}
  }

  override fun onPictureInPictureModeChanged(
    isInPictureInPictureMode: Boolean,
    newConfig: Configuration
  ) {
    super.onPictureInPictureModeChanged(isInPictureInPictureMode, newConfig)
    val inFloating = isInPictureInPictureMode ||
      (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N && isInMultiWindowMode)
    emitPipState(inFloating)
  }

  override fun onMultiWindowModeChanged(
    isInMultiWindowMode: Boolean,
    newConfig: Configuration
  ) {
    super.onMultiWindowModeChanged(isInMultiWindowMode, newConfig)
    val inFloating = isInMultiWindowMode ||
      (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && isInPictureInPictureMode)
    emitPipState(inFloating)
  }

  private fun updateLaunchFlag(intent: Intent?) {
    if (intent?.getBooleanExtra(EXTRA_INCOMING_CALL_LAUNCH, false) == true) {
      launchedForIncomingCall = true
      val callerId = intent.getStringExtra(EXTRA_CALL_ID) ?: ""
      val roomId = intent.getStringExtra(EXTRA_CALL_ROOM_ID) ?: ""
      if (callerId.isNotEmpty() || roomId.isNotEmpty()) {
        pendingCallData = mapOf(
          "callerId" to callerId,
          "callerName" to (intent.getStringExtra(EXTRA_CALLER_NAME) ?: "Unknown"),
          "callType" to (intent.getStringExtra(EXTRA_CALL_TYPE) ?: "audio"),
          "roomId" to roomId,
          "type" to (intent.getStringExtra(EXTRA_CALL_KIND) ?: "call")
        )
      }
    } else if (intent?.action == Intent.ACTION_MAIN && intent.hasCategory(Intent.CATEGORY_LAUNCHER)) {
      launchedForIncomingCall = false
      pendingCallData = null
    }
  }

  private fun applyLockScreenWindowFlags() {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
      setShowWhenLocked(true)
      setTurnScreenOn(true)
      window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
    } else {
      @Suppress("DEPRECATION")
      window.addFlags(
        WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED or
          WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON or
          WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON
      )
    }
  }

  override fun onCreate(savedInstanceState: Bundle?) {
    updateLaunchFlag(intent)
    super.onCreate(savedInstanceState)
    applyLockScreenWindowFlags()
  }

  override fun dispatchKeyEvent(event: KeyEvent): Boolean {
    if (event.action == KeyEvent.ACTION_DOWN) {
      when (event.keyCode) {
        KeyEvent.KEYCODE_VOLUME_UP,
        KeyEvent.KEYCODE_VOLUME_DOWN,
        KeyEvent.KEYCODE_VOLUME_MUTE -> {
          if (AudioRouterModule.isRinging()) {
            AudioRouterModule.silenceIncomingCall(this)
            return true
          }
        }
      }
    }
    return super.dispatchKeyEvent(event)
  }

  override fun onResume() {
    super.onResume()
    isActivityInForeground = true
    lastResumedAtMs = System.currentTimeMillis()
  }

  override fun onPause() {
    isActivityInForeground = false
    super.onPause()
  }

  override fun onNewIntent(intent: Intent) {
    updateLaunchFlag(intent)
    super.onNewIntent(intent)
    setIntent(intent)
    if (launchedForIncomingCall) {
      applyLockScreenWindowFlags()
    }
  }

  /**
   * Returns the name of the main component registered from JavaScript. This is used to schedule
   * rendering of the component.
   */
  override fun getMainComponentName(): String = "Chatapp"

  /**
   * Returns the instance of the [ReactActivityDelegate]. We use [DefaultReactActivityDelegate]
   * which allows you to enable New Architecture with a single boolean flags [fabricEnabled]
   */
  override fun createReactActivityDelegate(): ReactActivityDelegate =
      DefaultReactActivityDelegate(this, mainComponentName, fabricEnabled)
}
