package com.chatapp

import android.content.Context
import android.media.AudioAttributes
import android.media.AudioManager
import android.media.Ringtone
import android.media.RingtoneManager
import android.os.Build
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.Promise

class AudioRouterModule(private val reactContext: ReactApplicationContext) :
    ReactContextBaseJavaModule(reactContext) {

    private val audioManager: AudioManager by lazy {
        reactContext.getSystemService(Context.AUDIO_SERVICE) as AudioManager
    }

    private var ringtone: Ringtone? = null

    override fun getName(): String {
        return "AudioRouter"
    }

    private fun stopRingtoneInternal() {
        try {
            ringtone?.let {
                if (it.isPlaying) {
                    it.stop()
                }
            }
            ringtone = null
        } catch (_: Exception) {
            ringtone = null
        }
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
            val uri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE)
                ?: RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM)
                ?: RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION)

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

            ringtone = rt
            rt.play()
            promise.resolve(true)
        } catch (e: Exception) {
            promise.reject("RINGTONE_ERROR", e.message)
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
