package com.deskarcade.app

import android.Manifest
import android.content.Intent
import android.os.Build
import android.os.Handler
import android.os.Looper
import androidx.core.content.ContextCompat
import com.getcapacitor.JSArray
import com.getcapacitor.JSObject
import com.getcapacitor.PermissionState
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import com.getcapacitor.annotation.Permission
import com.getcapacitor.annotation.PermissionCallback

@CapacitorPlugin(
    name = "LanServer",
    permissions = [
        Permission(
            alias = "notifications",
            strings = [Manifest.permission.POST_NOTIFICATIONS]
        )
    ]
)
class LanServerPlugin : Plugin() {

    private val mainHandler = Handler(Looper.getMainLooper())

    @PluginMethod
    fun startServer(call: PluginCall) {
        // Request POST_NOTIFICATIONS gracefully on Android 13+ (non-blocking: still starts server even if denied)
        if (
            Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
            getPermissionState("notifications") != PermissionState.GRANTED
        ) {
            requestPermissionForAlias("notifications", call, "notificationsPermsCallback")
            return
        }
        launchServiceAndResolve(call)
    }

    @PermissionCallback
    private fun notificationsPermsCallback(call: PluginCall) {
        // Proceed regardless so offline LAN hosting always works even if notification permission is declined
        launchServiceAndResolve(call)
    }

    private fun launchServiceAndResolve(call: PluginCall) {
        val httpPort = call.getInt("httpPort", 8080) ?: 8080
        val wsPort = call.getInt("wsPort", 8081) ?: 8081

        val intent = Intent(context, LanServerService::class.java).apply {
            action = LanServerService.ACTION_START
            putExtra(LanServerService.EXTRA_HTTP_PORT, httpPort)
            putExtra(LanServerService.EXTRA_WS_PORT, wsPort)
        }

        try {
            ContextCompat.startForegroundService(context, intent)
        } catch (e: Exception) {
            call.reject("Failed to start LAN foreground service: ${e.message}", e)
            return
        }

        // Wait briefly for HTTP & WS sockets to finish binding and report resolved ports + LAN IPs
        pollUntilRunning(call, attemptsLeft = 20)
    }

    private fun pollUntilRunning(call: PluginCall, attemptsLeft: Int) {
        if (LanServerService.isRunning) {
            call.resolve(buildStatusObject())
            return
        }
        if (attemptsLeft <= 0) {
            call.reject("LAN server did not finish starting in time.")
            return
        }
        mainHandler.postDelayed({ pollUntilRunning(call, attemptsLeft - 1) }, 120)
    }

    @PluginMethod
    fun stopServer(call: PluginCall) {
        val intent = Intent(context, LanServerService::class.java).apply {
            action = LanServerService.ACTION_STOP
        }
        try {
            context.startService(intent)
        } catch (_: Exception) {
            context.stopService(Intent(context, LanServerService::class.java))
        }
        val ret = JSObject().apply {
            put("stopped", true)
        }
        call.resolve(ret)
    }

    @PluginMethod
    fun getServerStatus(call: PluginCall) {
        call.resolve(buildStatusObject())
    }

    private fun buildStatusObject(): JSObject {
        val ips = LanServerService.discoverLocalIpv4Addresses()
        val jsIps = JSArray()
        for (ip in ips) {
            jsIps.put(ip)
        }
        return JSObject().apply {
            put("running", LanServerService.isRunning)
            put("ips", jsIps)
            put("primaryIp", ips.firstOrNull() ?: "127.0.0.1")
            put("httpPort", LanServerService.activeHttpPort)
            put("wsPort", LanServerService.activeWsPort)
        }
    }
}
