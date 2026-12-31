package com.chatapp

import android.app.NotificationManager
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.media.AudioAttributes
import android.media.AudioManager
import android.media.Ringtone
import android.media.RingtoneManager
import android.os.Build
import android.os.Vibrator
import android.os.VibratorManager
import android.provider.Settings
import android.net.Uri
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.ReadableMap
import com.facebook.react.bridge.WritableMap

class AudioRouterModule(private val reactContext: ReactApplicationContext) :
    ReactContextBaseJavaModule(reactContext) {

    private val audioManager: AudioManager by lazy {
        reactContext.getSystemService(Context.AUDIO_SERVICE) as AudioManager
    }

    companion object {
        private const val ACTION_VOLUME_CHANGED = "android.media.VOLUME_CHANGED_ACTION"

        @Volatile
        private var activeRingtone: Ringtone? = null

        @Volatile
        private var ringing: Boolean = false

        @Volatile
        private var ringStartedAtMs: Long = 0L

        @Volatile
        private var appContextRef: Context? = null

        private var silenceReceiverRegistered: Boolean = false

        private val silenceReceiver = object : BroadcastReceiver() {
            override fun onReceive(context: Context?, intent: Intent?) {
                if (!isRinging()) return
                val action = intent?.action ?: return
                if (action == Intent.ACTION_SCREEN_OFF) {
                    context?.let { silenceIncomingCall(it) }
                } else if (action == ACTION_VOLUME_CHANGED) {
                    // Ignore any initial sticky broadcast fired right when ringing begins
                    if (System.currentTimeMillis() - ringStartedAtMs < 350L) return
                    context?.let { silenceIncomingCall(it) }
                }
            }
        }

        private fun registerSilenceReceiver(context: Context) {
            val appCtx = context.applicationContext ?: context
            appContextRef = appCtx
            if (silenceReceiverRegistered) return
            try {
                val filter = IntentFilter().apply {
                    addAction(Intent.ACTION_SCREEN_OFF)
                    addAction(ACTION_VOLUME_CHANGED)
                }
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                    appCtx.registerReceiver(silenceReceiver, filter, Context.RECEIVER_EXPORTED)
                } else {
                    appCtx.registerReceiver(silenceReceiver, filter)
                }
                silenceReceiverRegistered = true
            } catch (_: Exception) {}
        }

        private fun unregisterSilenceReceiver() {
            if (!silenceReceiverRegistered) return
            try {
                appContextRef?.unregisterReceiver(silenceReceiver)
            } catch (_: Exception) {}
            silenceReceiverRegistered = false
        }

        fun isRinging(): Boolean {
            return ringing || (activeRingtone?.isPlaying == true)
        }

        fun silenceIncomingCall(context: Context) {
            ringing = false
            unregisterSilenceReceiver()
            try {
                activeRingtone?.let {
                    if (it.isPlaying) {
                        it.stop()
                    }
                }
            } catch (_: Exception) {}
            activeRingtone = null

            try {
                val appCtx = context.applicationContext ?: context
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                    val vm = appCtx.getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as? VibratorManager
                    vm?.defaultVibrator?.cancel()
                } else {
                    @Suppress("DEPRECATION")
                    val vibrator = appCtx.getSystemService(Context.VIBRATOR_SERVICE) as? Vibrator
                    vibrator?.cancel()
                }
            } catch (_: Exception) {}
        }
    }

    override fun getName(): String {
        return "AudioRouter"
    }

    private fun stopRingtoneInternal() {
        silenceIncomingCall(reactContext)
    }

    @ReactMethod
    fun getRingtoneUri(promise: Promise) {
        try {
            val uri = RingtoneManager.getActualDefaultRingtoneUri(
                reactContext,
                RingtoneManager.TYPE_RINGTONE
            ) ?: RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE)
            promise.resolve(uri?.toString())
        } catch (e: Exception) {
            promise.resolve(null)
        }
    }

    @ReactMethod
    fun playRingtone(promise: Promise) {
        try {
            stopRingtoneInternal()
            val uri = RingtoneManager.getActualDefaultRingtoneUri(
                reactContext,
                RingtoneManager.TYPE_RINGTONE
            )
                ?: RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE)
                ?: RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM)

            if (uri == null) {
                promise.resolve(false)
                return
            }

            val rt = RingtoneManager.getRingtone(reactContext, uri)
            if (rt == null) {
                promise.resolve(false)
                return
            }

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
                rt.audioAttributes = AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                    .build()
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                rt.isLooping = true
            }

            activeRingtone = rt
            ringing = true
            ringStartedAtMs = System.currentTimeMillis()
            registerSilenceReceiver(reactContext)
            rt.play()
            promise.resolve(true)
        } catch (e: Exception) {
            promise.reject("RINGTONE_ERROR", e.message)
        }
    }

    @ReactMethod
    fun launchIncomingCallScreen(callData: ReadableMap?, promise: Promise) {
        try {
            val callerId = callData?.let { if (it.hasKey("callerId")) it.getString("callerId") else null } ?: ""
            val callerName = callData?.let { if (it.hasKey("callerName")) it.getString("callerName") else null } ?: "Unknown"
            val callType = callData?.let { if (it.hasKey("callType")) it.getString("callType") else null } ?: "audio"
            val roomId = callData?.let { if (it.hasKey("roomId")) it.getString("roomId") else null } ?: ""
            val kind = callData?.let { if (it.hasKey("type")) it.getString("type") else null } ?: "call"

            MainActivity.launchedForIncomingCall = true
            MainActivity.pendingCallData = mapOf(
                "callerId" to callerId,
                "callerName" to callerName,
                "callType" to callType,
                "roomId" to roomId,
                "type" to kind
            )

            val intent = Intent(reactContext, MainActivity::class.java).apply {
                putExtra(MainActivity.EXTRA_INCOMING_CALL_LAUNCH, true)
                putExtra(MainActivity.EXTRA_CALL_ID, callerId)
                putExtra(MainActivity.EXTRA_CALLER_NAME, callerName)
                putExtra(MainActivity.EXTRA_CALL_TYPE, callType)
                putExtra(MainActivity.EXTRA_CALL_ROOM_ID, roomId)
                putExtra(MainActivity.EXTRA_CALL_KIND, kind)
                addFlags(
                    Intent.FLAG_ACTIVITY_NEW_TASK or
                        Intent.FLAG_ACTIVITY_SINGLE_TOP or
                        Intent.FLAG_ACTIVITY_CLEAR_TOP or
                        Intent.FLAG_ACTIVITY_REORDER_TO_FRONT
                )
            }
            reactContext.startActivity(intent)
            promise.resolve(true)
        } catch (e: Exception) {
            promise.resolve(false)
        }
    }

    @ReactMethod(isBlockingSynchronousMethod = true)
    fun wasLaunchedForIncomingCall(): Boolean {
        return MainActivity.launchedForIncomingCall
    }

    @ReactMethod(isBlockingSynchronousMethod = true)
    fun getInitialIncomingCallData(): WritableMap? {
        val data = MainActivity.pendingCallData ?: return null
        return Arguments.createMap().apply {
            data.forEach { (key, value) ->
                putString(key, value)
            }
        }
    }

    @ReactMethod
    fun clearPendingCallData(promise: Promise) {
        try {
            MainActivity.launchedForIncomingCall = false
            MainActivity.pendingCallData = null
            promise.resolve(true)
        } catch (e: Exception) {
            promise.resolve(false)
        }
    }

    @ReactMethod
    fun minimizeApp(promise: Promise) {
        try {
            val activity = reactContext.currentActivity
            if (activity != null) {
                activity.runOnUiThread {
                    try {
                        activity.moveTaskToBack(true)
                        promise.resolve(true)
                    } catch (e: Exception) {
                        promise.resolve(false)
                    }
                }
            } else {
                promise.resolve(false)
            }
        } catch (e: Exception) {
            promise.resolve(false)
        }
    }

    @ReactMethod
    fun closeAppAfterCall(promise: Promise) {
        try {
            MainActivity.launchedForIncomingCall = false
            MainActivity.pendingCallData = null
            stopRingtoneInternal()
            audioManager.isSpeakerphoneOn = false
            audioManager.mode = AudioManager.MODE_NORMAL
            val activity = reactContext.currentActivity
            if (activity != null) {
                activity.runOnUiThread {
                    try {
                        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
                            activity.finishAndRemoveTask()
                        } else {
                            activity.finish()
                        }
                        promise.resolve(true)
                    } catch (e: Exception) {
                        promise.resolve(false)
                    }
                }
            } else {
                promise.resolve(false)
            }
        } catch (e: Exception) {
            promise.resolve(false)
        }
    }

    @ReactMethod
    fun canDrawOverlays(promise: Promise) {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                promise.resolve(Settings.canDrawOverlays(reactContext))
            } else {
                promise.resolve(true)
            }
        } catch (e: Exception) {
            promise.resolve(true)
        }
    }

    @ReactMethod
    fun openOverlayPermissionSettings(promise: Promise) {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                val intent = Intent(
                    Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                    Uri.parse("package:${reactContext.packageName}")
                ).apply {
                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                }
                reactContext.startActivity(intent)
            }
            promise.resolve(true)
        } catch (e: Exception) {
            promise.resolve(false)
        }
    }

    @ReactMethod
    fun canUseFullScreenIntent(promise: Promise) {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
                val nm = reactContext.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
                promise.resolve(nm.canUseFullScreenIntent())
            } else {
                promise.resolve(true)
            }
        } catch (e: Exception) {
            promise.resolve(true)
        }
    }

    @ReactMethod
    fun openFullScreenIntentSettings(promise: Promise) {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
                val intent = Intent(Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT).apply {
                    data = Uri.parse("package:${reactContext.packageName}")
                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                }
                reactContext.startActivity(intent)
            }
            promise.resolve(true)
        } catch (e: Exception) {
            promise.resolve(false)
        }
    }

    @ReactMethod
    fun stopRingtone(promise: Promise) {
        try {
            stopRingtoneInternal()
            promise.resolve(true)
        } catch (e: Exception) {
            promise.reject("RINGTONE_ERROR", e.message)
        }
    }

    @ReactMethod
    fun playNotificationSound(promise: Promise) {
        try {
            val uri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION)
                ?: RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE)

            if (uri == null) {
                promise.resolve(false)
                return
            }

            val rt = RingtoneManager.getRingtone(reactContext, uri)
            if (rt == null) {
                promise.resolve(false)
                return
            }

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
                rt.audioAttributes = AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_NOTIFICATION)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                    .build()
            }

            rt.play()
            promise.resolve(true)
        } catch (e: Exception) {
            promise.reject("NOTIFICATION_SOUND_ERROR", e.message)
        }
    }

    @ReactMethod
    fun setSpeakerphoneOn(on: Boolean, promise: Promise) {
        try {
            stopRingtoneInternal()
            audioManager.mode = AudioManager.MODE_IN_COMMUNICATION
            audioManager.isSpeakerphoneOn = on
            promise.resolve(on)
        } catch (e: Exception) {
            promise.reject("ERROR", e.message)
        }
    }

    @ReactMethod
    fun isSpeakerphoneOn(promise: Promise) {
        try {
            promise.resolve(audioManager.isSpeakerphoneOn)
        } catch (e: Exception) {
            promise.reject("ERROR", e.message)
        }
    }

    @ReactMethod
    fun resetAudioMode(promise: Promise) {
        try {
            stopRingtoneInternal()
            audioManager.isSpeakerphoneOn = false
            audioManager.mode = AudioManager.MODE_NORMAL
            promise.resolve(true)
        } catch (e: Exception) {
            promise.reject("ERROR", e.message)
        }
    }
}
