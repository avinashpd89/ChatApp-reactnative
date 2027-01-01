package com.chatapp

import android.app.NotificationManager
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.media.AudioAttributes
import android.media.AudioDeviceCallback
import android.media.AudioDeviceInfo
import android.media.AudioManager
import android.media.Ringtone
import android.media.RingtoneManager
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.PowerManager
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
import com.facebook.react.bridge.WritableArray
import com.facebook.react.bridge.WritableMap
import com.facebook.react.modules.core.DeviceEventManagerModule

class AudioRouterModule(private val reactContext: ReactApplicationContext) :
    ReactContextBaseJavaModule(reactContext) {

    private val audioManager: AudioManager by lazy {
        reactContext.getSystemService(Context.AUDIO_SERVICE) as AudioManager
    }

    @Volatile
    private var inCallAudioActive: Boolean = false

    @Volatile
    private var preferSpeakerWhenNoHeadset: Boolean = false

    @Volatile
    private var currentAudioRoute: String = "earpiece"

    private var audioDeviceCallbackRegistered: Boolean = false

    private val mainHandler = Handler(Looper.getMainLooper())

    private val audioDeviceCallback = object : AudioDeviceCallback() {
        override fun onAudioDevicesAdded(addedDevices: Array<out AudioDeviceInfo>?) {
            if (!inCallAudioActive) return
            val hasNewBt = addedDevices?.any { isBluetoothDevice(it) } == true
            val hasNewWired = addedDevices?.any { isWiredDevice(it) } == true
            if (hasNewBt) {
                applyAudioRouteInternal("bluetooth")
            } else if (hasNewWired && currentAudioRoute != "bluetooth") {
                applyAudioRouteInternal("wired")
            } else {
                emitAudioRouteChanged()
            }
        }

        override fun onAudioDevicesRemoved(removedDevices: Array<out AudioDeviceInfo>?) {
            if (!inCallAudioActive) return
            val available = getAvailableRouteIds()
            if (!available.contains(currentAudioRoute)) {
                val fallback = pickBestRoute(available, preferSpeakerWhenNoHeadset)
                applyAudioRouteInternal(fallback)
            } else {
                emitAudioRouteChanged()
            }
        }
    }

    private fun isBluetoothDevice(device: AudioDeviceInfo): Boolean {
        return when (device.type) {
            AudioDeviceInfo.TYPE_BLUETOOTH_SCO,
            AudioDeviceInfo.TYPE_BLUETOOTH_A2DP -> true
            AudioDeviceInfo.TYPE_BLE_HEADSET,
            AudioDeviceInfo.TYPE_BLE_SPEAKER -> Build.VERSION.SDK_INT >= Build.VERSION_CODES.S
            else -> false
        }
    }

    private fun isWiredDevice(device: AudioDeviceInfo): Boolean {
        return when (device.type) {
            AudioDeviceInfo.TYPE_WIRED_HEADSET,
            AudioDeviceInfo.TYPE_WIRED_HEADPHONES,
            AudioDeviceInfo.TYPE_USB_HEADSET,
            AudioDeviceInfo.TYPE_USB_DEVICE -> true
            else -> false
        }
    }

    private fun getBluetoothDeviceLabel(): String {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                val devices = audioManager.getDevices(AudioManager.GET_DEVICES_OUTPUTS)
                val bt = devices.firstOrNull { isBluetoothDevice(it) }
                val name = bt?.productName?.toString()?.trim()
                if (!name.isNullOrEmpty() && !name.equals("unknown", ignoreCase = true)) {
                    return name
                }
            }
        } catch (_: Exception) {}
        return "Bluetooth"
    }

    private fun getWiredDeviceLabel(): String {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                val devices = audioManager.getDevices(AudioManager.GET_DEVICES_OUTPUTS)
                val wired = devices.firstOrNull { isWiredDevice(it) }
                val name = wired?.productName?.toString()?.trim()
                if (!name.isNullOrEmpty() && !name.equals("unknown", ignoreCase = true)) {
                    return name
                }
            }
        } catch (_: Exception) {}
        return "Earphones"
    }

    private fun getAvailableRouteIds(): Set<String> {
        val ids = linkedSetOf<String>()
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                val outputs = audioManager.getDevices(AudioManager.GET_DEVICES_OUTPUTS)
                if (outputs.any { isBluetoothDevice(it) }) {
                    ids.add("bluetooth")
                }
                if (outputs.any { isWiredDevice(it) }) {
                    ids.add("wired")
                }
                if (outputs.any { it.type == AudioDeviceInfo.TYPE_BUILTIN_EARPIECE }) {
                    ids.add("earpiece")
                }
            } else {
                ids.add("earpiece")
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                val commDevices = audioManager.availableCommunicationDevices
                if (commDevices.any { isBluetoothDevice(it) }) {
                    ids.add("bluetooth")
                }
                if (commDevices.any { isWiredDevice(it) }) {
                    ids.add("wired")
                }
                if (commDevices.any { it.type == AudioDeviceInfo.TYPE_BUILTIN_EARPIECE }) {
                    ids.add("earpiece")
                }
            }
        } catch (_: Exception) {}
        ids.add("speaker")
        return ids
    }

    private fun buildAvailableRoutesArray(): WritableArray {
        val arr = Arguments.createArray()
        val ids = getAvailableRouteIds()
        if (ids.contains("bluetooth")) {
            arr.pushMap(Arguments.createMap().apply {
                putString("id", "bluetooth")
                putString("label", getBluetoothDeviceLabel())
                putString("type", "bluetooth")
            })
        }
        if (ids.contains("wired")) {
            arr.pushMap(Arguments.createMap().apply {
                putString("id", "wired")
                putString("label", getWiredDeviceLabel())
                putString("type", "wired")
            })
        }
        if (ids.contains("earpiece")) {
            arr.pushMap(Arguments.createMap().apply {
                putString("id", "earpiece")
                putString("label", "Phone")
                putString("type", "earpiece")
            })
        }
        arr.pushMap(Arguments.createMap().apply {
            putString("id", "speaker")
            putString("label", "Speaker")
            putString("type", "speaker")
        })
        return arr
    }

    private fun pickBestRoute(available: Set<String>, preferSpeaker: Boolean): String {
        return when {
            available.contains("bluetooth") -> "bluetooth"
            available.contains("wired") -> "wired"
            preferSpeaker -> "speaker"
            available.contains("earpiece") -> "earpiece"
            else -> "speaker"
        }
    }

    private fun registerAudioDeviceCallbackIfNeeded() {
        if (audioDeviceCallbackRegistered) return
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            try {
                audioManager.registerAudioDeviceCallback(audioDeviceCallback, mainHandler)
                audioDeviceCallbackRegistered = true
            } catch (_: Exception) {}
        }
    }

    private fun unregisterAudioDeviceCallbackIfNeeded() {
        if (!audioDeviceCallbackRegistered) return
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            try {
                audioManager.unregisterAudioDeviceCallback(audioDeviceCallback)
            } catch (_: Exception) {}
        }
        audioDeviceCallbackRegistered = false
    }

    private fun emitAudioRouteChanged() {
        try {
            val payload = Arguments.createMap().apply {
                putString("route", currentAudioRoute)
                putArray("availableRoutes", buildAvailableRoutesArray())
            }
            reactContext
                .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
                .emit("onAudioRouteChanged", payload)
        } catch (_: Exception) {}
    }

    private fun applyAudioRouteInternal(requestedRoute: String): String {
        val available = getAvailableRouteIds()
        val route = if (available.contains(requestedRoute)) {
            requestedRoute
        } else {
            pickBestRoute(available, preferSpeakerWhenNoHeadset)
        }

        try {
            stopRingtoneInternal()
            inCallAudioActive = true
            registerAudioDeviceCallbackIfNeeded()
            audioManager.mode = AudioManager.MODE_IN_COMMUNICATION

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                val commDevices = audioManager.availableCommunicationDevices
                val targetDevice = when (route) {
                    "bluetooth" -> commDevices.firstOrNull {
                        it.type == AudioDeviceInfo.TYPE_BLE_HEADSET
                    } ?: commDevices.firstOrNull {
                        it.type == AudioDeviceInfo.TYPE_BLUETOOTH_SCO
                    } ?: commDevices.firstOrNull { isBluetoothDevice(it) }
                    "wired" -> commDevices.firstOrNull { isWiredDevice(it) }
                    "speaker" -> commDevices.firstOrNull {
                        it.type == AudioDeviceInfo.TYPE_BUILTIN_SPEAKER
                    }
                    "earpiece" -> commDevices.firstOrNull {
                        it.type == AudioDeviceInfo.TYPE_BUILTIN_EARPIECE
                    }
                    else -> null
                }

                if (targetDevice != null) {
                    audioManager.setCommunicationDevice(targetDevice)
                } else if (route == "speaker") {
                    audioManager.clearCommunicationDevice()
                    @Suppress("DEPRECATION")
                    audioManager.isSpeakerphoneOn = true
                } else {
                    audioManager.clearCommunicationDevice()
                    @Suppress("DEPRECATION")
                    audioManager.isSpeakerphoneOn = false
                }
            } else {
                when (route) {
                    "bluetooth" -> {
                        @Suppress("DEPRECATION")
                        audioManager.isSpeakerphoneOn = false
                        @Suppress("DEPRECATION")
                        audioManager.startBluetoothSco()
                        @Suppress("DEPRECATION")
                        audioManager.isBluetoothScoOn = true
                    }
                    "wired", "earpiece" -> {
                        @Suppress("DEPRECATION")
                        if (audioManager.isBluetoothScoOn) {
                            audioManager.isBluetoothScoOn = false
                            audioManager.stopBluetoothSco()
                        }
                        @Suppress("DEPRECATION")
                        audioManager.isSpeakerphoneOn = false
                    }
                    "speaker" -> {
                        @Suppress("DEPRECATION")
                        if (audioManager.isBluetoothScoOn) {
                            audioManager.isBluetoothScoOn = false
                            audioManager.stopBluetoothSco()
                        }
                        @Suppress("DEPRECATION")
                        audioManager.isSpeakerphoneOn = true
                    }
                }
            }
        } catch (_: Exception) {}

        currentAudioRoute = route
        emitAudioRouteChanged()
        return route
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
            // Android 10+ silently blocks background startActivity() unless overlay permission
            // is granted. Return false so JS relies on Notifee's fullScreenAction notification.
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q && !Settings.canDrawOverlays(reactContext)) {
                promise.resolve(false)
                return
            }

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
            val startedAtMs = System.currentTimeMillis()
            reactContext.startActivity(intent)

            // Wait briefly and confirm MainActivity actually resumed before resolving true.
            // On Android 10–16 and some OEM skins, background startActivity() can be silently
            // dropped without throwing; checking resume prevents missing the incoming call UI.
            mainHandler.postDelayed({
                val opened = MainActivity.isActivityInForeground ||
                    MainActivity.lastResumedAtMs >= startedAtMs
                promise.resolve(opened)
            }, 600L)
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
    fun isIgnoringBatteryOptimizations(promise: Promise) {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                val pm = reactContext.getSystemService(Context.POWER_SERVICE) as? PowerManager
                promise.resolve(pm?.isIgnoringBatteryOptimizations(reactContext.packageName) ?: true)
            } else {
                promise.resolve(true)
            }
        } catch (e: Exception) {
            promise.resolve(true)
        }
    }

    @ReactMethod
    fun openBatteryOptimizationSettings(promise: Promise) {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                val intent = Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS).apply {
                    data = Uri.parse("package:${reactContext.packageName}")
                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                }
                reactContext.startActivity(intent)
            }
            promise.resolve(true)
        } catch (e: Exception) {
            try {
                val fallback = Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS).apply {
                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                }
                reactContext.startActivity(fallback)
                promise.resolve(true)
            } catch (_: Exception) {
                promise.resolve(false)
            }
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
            val route = applyAudioRouteInternal(if (on) "speaker" else "earpiece")
            promise.resolve(route == "speaker")
        } catch (e: Exception) {
            promise.reject("ERROR", e.message)
        }
    }

    @ReactMethod
    fun setAudioRoute(route: String, promise: Promise) {
        try {
            val applied = applyAudioRouteInternal(route)
            promise.resolve(applied)
        } catch (e: Exception) {
            promise.reject("ERROR", e.message)
        }
    }

    @ReactMethod
    fun autoSelectBestAudioRoute(preferSpeaker: Boolean, promise: Promise) {
        try {
            preferSpeakerWhenNoHeadset = preferSpeaker
            val available = getAvailableRouteIds()
            val best = pickBestRoute(available, preferSpeaker)
            val applied = applyAudioRouteInternal(best)
            promise.resolve(applied)
        } catch (e: Exception) {
            promise.reject("ERROR", e.message)
        }
    }

    @ReactMethod
    fun getAvailableAudioRoutes(promise: Promise) {
        try {
            val payload = Arguments.createMap().apply {
                putString("currentRoute", currentAudioRoute)
                putArray("routes", buildAvailableRoutesArray())
            }
            promise.resolve(payload)
        } catch (e: Exception) {
            promise.reject("ERROR", e.message)
        }
    }

    @ReactMethod
    fun isSpeakerphoneOn(promise: Promise) {
        try {
            promise.resolve(currentAudioRoute == "speaker" || audioManager.isSpeakerphoneOn)
        } catch (e: Exception) {
            promise.reject("ERROR", e.message)
        }
    }

    @ReactMethod
    fun resetAudioMode(promise: Promise) {
        try {
            stopRingtoneInternal()
            inCallAudioActive = false
            preferSpeakerWhenNoHeadset = false
            unregisterAudioDeviceCallbackIfNeeded()
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                try {
                    audioManager.clearCommunicationDevice()
                } catch (_: Exception) {}
            } else {
                try {
                    @Suppress("DEPRECATION")
                    if (audioManager.isBluetoothScoOn) {
                        audioManager.isBluetoothScoOn = false
                        audioManager.stopBluetoothSco()
                    }
                } catch (_: Exception) {}
            }
            @Suppress("DEPRECATION")
            audioManager.isSpeakerphoneOn = false
            audioManager.mode = AudioManager.MODE_NORMAL
            currentAudioRoute = "earpiece"
            emitAudioRouteChanged()
            promise.resolve(true)
        } catch (e: Exception) {
            promise.reject("ERROR", e.message)
        }
    }

    @ReactMethod
    fun setCallPipState(active: Boolean, isVideo: Boolean, promise: Promise) {
        try {
            MainActivity.isCallActiveForPip = active
            MainActivity.isVideoCallForPip = isVideo
            val activity = reactContext.currentActivity as? MainActivity
            activity?.updatePipParams()
            promise.resolve(true)
        } catch (e: Exception) {
            promise.resolve(false)
        }
    }

    @ReactMethod
    fun enterPipMode(promise: Promise) {
        try {
            val activity = reactContext.currentActivity as? MainActivity
            if (activity != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                activity.runOnUiThread {
                    val entered = activity.enterPipMode()
                    promise.resolve(entered)
                }
            } else {
                promise.resolve(false)
            }
        } catch (e: Exception) {
            promise.resolve(false)
        }
    }
}
