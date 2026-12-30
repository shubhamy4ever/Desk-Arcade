package com.deskarcade.app

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.content.res.AssetManager
import android.net.wifi.WifiManager
import android.os.Build
import android.os.IBinder
import android.os.PowerManager
import android.util.Log
import androidx.core.app.NotificationCompat
import fi.iki.elonen.NanoHTTPD
import org.java_websocket.WebSocket
import org.java_websocket.handshake.ClientHandshake
import org.java_websocket.server.WebSocketServer
import org.json.JSONArray
import org.json.JSONObject
import java.io.IOException
import java.io.InputStream
import java.net.Inet4Address
import java.net.InetSocketAddress
import java.net.NetworkInterface
import java.util.UUID
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit

class LanServerService : Service() {

    companion object {
        private const val TAG = "LanServerService"
        private const val CHANNEL_ID = "desk_arcade_lan_host"
        private const val NOTIFICATION_ID = 8080

        const val ACTION_START = "com.deskarcade.app.action.START_LAN"
        const val ACTION_STOP = "com.deskarcade.app.action.STOP_LAN"
        const val EXTRA_HTTP_PORT = "httpPort"
        const val EXTRA_WS_PORT = "wsPort"

        @Volatile
        var isRunning: Boolean = false
            private set

        @Volatile
        var activeHttpPort: Int = 8080
            private set

        @Volatile
        var activeWsPort: Int = 8081
            private set

        @Volatile
        var activeIps: List<String> = listOf("127.0.0.1")
            private set

        fun discoverLocalIpv4Addresses(): List<String> {
            data class Candidate(val ip: String, val name: String, val priority: Int)
            val candidates = mutableListOf<Candidate>()

            try {
                val interfaces = NetworkInterface.getNetworkInterfaces() ?: return listOf("127.0.0.1")
                for (nif in interfaces) {
                    if (!nif.isUp || nif.isLoopback) continue
                    val name = nif.name.lowercase()

                    // Exclude cellular & VPN & dummy interfaces
                    if (
                        name.startsWith("rmnet") ||
                        name.startsWith("ccmni") ||
                        name.startsWith("tun") ||
                        name.startsWith("ppp") ||
                        name.startsWith("dummy") ||
                        name.startsWith("veth") ||
                        name.startsWith("p2p")
                    ) {
                        continue
                    }

                    val priority = when {
                        name.startsWith("ap") || name.startsWith("swlan") -> 0
                        name.startsWith("wlan") || name.startsWith("wifi") -> 1
                        name.startsWith("eth") -> 2
                        else -> 10
                    }

                    val addrs = nif.inetAddresses
                    while (addrs.hasMoreElements()) {
                        val addr = addrs.nextElement()
                        if (addr is Inet4Address && !addr.isLoopbackAddress) {
                            val host = addr.hostAddress ?: continue
                            candidates.add(Candidate(host, name, priority))
                        }
                    }
                }
            } catch (e: Exception) {
                Log.w(TAG, "Failed enumerating network interfaces", e)
            }

            val sorted = candidates
                .sortedWith(compareBy<Candidate> { it.priority }.thenBy { it.name })
                .map { it.ip }
                .distinct()

            return if (sorted.isNotEmpty()) sorted else listOf("127.0.0.1")
        }

        fun getStatusSnapshot(): JSONObject {
            val ips = discoverLocalIpv4Addresses()
            activeIps = ips
            return JSONObject().apply {
                put("running", isRunning)
                put("ips", JSONArray(ips))
                put("primaryIp", ips.firstOrNull() ?: "127.0.0.1")
                put("httpPort", activeHttpPort)
                put("wsPort", activeWsPort)
            }
        }
    }

    private var httpServer: StaticAssetHttpServer? = null
    private var wsRelayServer: DumbRelayWebSocketServer? = null
    private var wifiLock: WifiManager.WifiLock? = null
    private var wakeLock: PowerManager.WakeLock? = null

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            ACTION_STOP -> {
                stopServers()
                stopForegroundCompat()
                stopSelf()
                return START_NOT_STICKY
            }
            ACTION_START, null -> {
                val desiredHttp = intent?.getIntExtra(EXTRA_HTTP_PORT, 8080) ?: 8080
                val desiredWs = intent?.getIntExtra(EXTRA_WS_PORT, 8081) ?: 8081
                startForegroundCompat()
                if (!isRunning) {
                    startServers(desiredHttp, desiredWs)
                }
            }
        }
        return START_STICKY
    }

    override fun onDestroy() {
        stopServers()
        super.onDestroy()
    }

    private fun startForegroundCompat() {
        createNotificationChannel()
        val notification = buildNotification()
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            startForeground(
                NOTIFICATION_ID,
                notification,
                ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE
            )
        } else {
            startForeground(NOTIFICATION_ID, notification)
        }
    }

    private fun stopForegroundCompat() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
            stopForeground(STOP_FOREGROUND_REMOVE)
        } else {
            @Suppress("DEPRECATION")
            stopForeground(true)
        }
    }

    private fun createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = NotificationChannel(
                CHANNEL_ID,
                "Desk Arcade LAN Host",
                NotificationManager.IMPORTANCE_LOW
            ).apply {
                description = "Keeps the local LAN game server running while hosting"
                setShowBadge(false)
            }
            val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            nm.createNotificationChannel(channel)
        }
    }

    private fun buildNotification(): Notification {
        val launchIntent = Intent(this, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
        }
        val pendingFlags = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        } else {
            PendingIntent.FLAG_UPDATE_CURRENT
        }
        val pendingIntent = PendingIntent.getActivity(this, 0, launchIntent, pendingFlags)

        return NotificationCompat.Builder(this, CHANNEL_ID)
            .setContentTitle("Desk Arcade Host Active — Tap to return")
            .setContentText("Serving local LAN game lobby on port $activeHttpPort")
            .setSmallIcon(android.R.drawable.ic_media_play)
            .setOngoing(true)
            .setContentIntent(pendingIntent)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .build()
    }

    @Synchronized
    private fun startServers(desiredHttpPort: Int, desiredWsPort: Int) {
        stopServers()
        acquireLocks()

        val wsPort = startWebSocketWithFallback(desiredWsPort)
        val httpPort = startHttpWithFallback(desiredHttpPort, wsPort)

        activeWsPort = wsPort
        activeHttpPort = httpPort
        activeIps = discoverLocalIpv4Addresses()
        isRunning = httpServer != null && wsRelayServer != null

        // Refresh notification with resolved port
        val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        nm.notify(NOTIFICATION_ID, buildNotification())
        Log.i(TAG, "LAN Server ready: HTTP=$httpPort WS=$wsPort IPs=$activeIps")
    }

    private fun startWebSocketWithFallback(startPort: Int): Int {
        for (offset in 0 until 20) {
            val port = startPort + offset
            val latch = CountDownLatch(1)
            var failed = false
            val server = DumbRelayWebSocketServer(
                address = InetSocketAddress("0.0.0.0", port),
                onStarted = { latch.countDown() },
                onStartError = {
                    failed = true
                    latch.countDown()
                }
            )
            server.isReuseAddr = true
            server.connectionLostTimeout = 20
            try {
                server.start()
                latch.await(2, TimeUnit.SECONDS)
                if (!failed) {
                    wsRelayServer = server
                    return port
                }
                try {
                    server.stop(500)
                } catch (_: Exception) {
                }
            } catch (_: Exception) {
                try {
                    server.stop(500)
                } catch (_: Exception) {
                }
            }
        }
        throw IOException("Could not bind WebSocket server near port $startPort")
    }

    private fun startHttpWithFallback(startPort: Int, wsPort: Int): Int {
        for (offset in 0 until 20) {
            val port = startPort + offset
            try {
                val server = StaticAssetHttpServer(
                    port = port,
                    wsPort = wsPort,
                    assetManager = assets
                )
                server.start(NanoHTTPD.SOCKET_READ_TIMEOUT, false)
                httpServer = server
                return port
            } catch (e: IOException) {
                Log.w(TAG, "HTTP port $port busy, trying next", e)
            }
        }
        throw IOException("Could not bind HTTP server near port $startPort")
    }

    @Synchronized
    private fun stopServers() {
        isRunning = false
        try {
            httpServer?.stop()
        } catch (e: Exception) {
            Log.w(TAG, "Error stopping HTTP server", e)
        } finally {
            httpServer = null
        }

        try {
            wsRelayServer?.stop(1000)
        } catch (e: Exception) {
            Log.w(TAG, "Error stopping WebSocket server", e)
        } finally {
            wsRelayServer = null
        }

        releaseLocks()
    }

    private fun acquireLocks() {
        try {
            val wifiManager = applicationContext.getSystemService(Context.WIFI_SERVICE) as WifiManager
            val mode = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                WifiManager.WIFI_MODE_FULL_LOW_LATENCY
            } else {
                @Suppress("DEPRECATION")
                WifiManager.WIFI_MODE_FULL_HIGH_PERF
            }
            wifiLock = wifiManager.createWifiLock(mode, "DeskArcade:WifiLock").apply {
                setReferenceCounted(false)
                acquire()
            }
        } catch (e: Exception) {
            Log.w(TAG, "Could not acquire WifiLock", e)
        }

        try {
            val pm = getSystemService(Context.POWER_SERVICE) as PowerManager
            wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "DeskArcade:WakeLock").apply {
                setReferenceCounted(false)
                acquire(4 * 60 * 60 * 1000L) // safety cap: 4 hours
            }
        } catch (e: Exception) {
            Log.w(TAG, "Could not acquire WakeLock", e)
        }
    }

    private fun releaseLocks() {
        try {
            if (wifiLock?.isHeld == true) wifiLock?.release()
        } catch (_: Exception) {
        } finally {
            wifiLock = null
        }

        try {
            if (wakeLock?.isHeld == true) wakeLock?.release()
        } catch (_: Exception) {
        } finally {
            wakeLock = null
        }
    }

    /**
     * Lightweight HTTP server serving Capacitor's bundled Vite dist/ assets from assets/public
     * plus /api/meta for WS port discovery.
     */
    private class StaticAssetHttpServer(
        private val port: Int,
        private val wsPort: Int,
        private val assetManager: AssetManager
    ) : NanoHTTPD(port) {

        private val mimeMap = mapOf(
            "html" to "text/html; charset=utf-8",
            "js" to "application/javascript; charset=utf-8",
            "mjs" to "application/javascript; charset=utf-8",
            "css" to "text/css; charset=utf-8",
            "json" to "application/json; charset=utf-8",
            "svg" to "image/svg+xml",
            "png" to "image/png",
            "jpg" to "image/jpeg",
            "jpeg" to "image/jpeg",
            "webp" to "image/webp",
            "ico" to "image/x-icon",
            "woff" to "font/woff",
            "woff2" to "font/woff2",
            "wasm" to "application/wasm"
        )

        override fun serve(session: IHTTPSession): Response {
            val uri = session.uri ?: "/"

            if (session.method == Method.OPTIONS) {
                return newFixedLengthResponse(Response.Status.NO_CONTENT, "text/plain", "").apply {
                    addCorsHeaders(this)
                }
            }

            if (uri == "/api/meta") {
                val ips = discoverLocalIpv4Addresses()
                val json = JSONObject().apply {
                    put("wsPort", wsPort)
                    put("httpPort", port)
                    put("ips", JSONArray(ips))
                    put("primaryIp", ips.firstOrNull() ?: "127.0.0.1")
                    put("mode", "android-native")
                }
                return newFixedLengthResponse(
                    Response.Status.OK,
                    "application/json; charset=utf-8",
                    json.toString()
                ).apply {
                    addHeader("Cache-Control", "no-store, no-cache, must-revalidate")
                    addCorsHeaders(this)
                }
            }

            val cleanPath = uri.trimStart('/').replace("..", "")
            val assetPath = if (cleanPath.isEmpty()) "public/index.html" else "public/$cleanPath"

            val stream: InputStream? = openAssetOrFallback(assetPath)
            if (stream == null) {
                return newFixedLengthResponse(
                    Response.Status.NOT_FOUND,
                    "text/plain; charset=utf-8",
                    "Not Found"
                ).apply { addCorsHeaders(this) }
            }

            val finalPath = if (assetExists(assetPath)) assetPath else "public/index.html"
            val ext = finalPath.substringAfterLast('.', "").lowercase()
            val mime = mimeMap[ext] ?: "application/octet-stream"
            val cacheHeader = if (ext == "html") {
                "no-store, no-cache, must-revalidate"
            } else if (finalPath.startsWith("public/assets/")) {
                "public, max-age=31536000, immutable"
            } else {
                "public, max-age=3600"
            }

            return newChunkedResponse(Response.Status.OK, mime, stream).apply {
                addHeader("Cache-Control", cacheHeader)
                addCorsHeaders(this)
            }
        }

        private fun assetExists(path: String): Boolean {
            return try {
                assetManager.open(path).close()
                true
            } catch (_: IOException) {
                false
            }
        }

        private fun openAssetOrFallback(path: String): InputStream? {
            return try {
                assetManager.open(path)
            } catch (_: IOException) {
                try {
                    assetManager.open("public/index.html")
                } catch (_: IOException) {
                    null
                }
            }
        }

        private fun addCorsHeaders(resp: Response) {
            resp.addHeader("Access-Control-Allow-Origin", "*")
            resp.addHeader("Access-Control-Allow-Methods", "GET, OPTIONS")
            resp.addHeader("Access-Control-Allow-Headers", "Content-Type")
        }
    }

    /**
     * Pure dumb WebSocket relay — zero game logic!
     * Routes all guest messages strictly to the Host (127.0.0.1) and allows Host to target or broadcast.
     */
    private class DumbRelayWebSocketServer(
        address: InetSocketAddress,
        private val onStarted: () -> Unit,
        private val onStartError: (Exception?) -> Unit
    ) : WebSocketServer(address) {

        private val connToId = ConcurrentHashMap<WebSocket, String>()
        private val guestSockets = ConcurrentHashMap<String, WebSocket>()

        @Volatile
        private var hostSocket: WebSocket? = null

        override fun onStart() {
            onStarted()
        }

        override fun onOpen(conn: WebSocket, handshake: ClientHandshake) {
            val connectionId = "c_${UUID.randomUUID().toString().take(8)}"
            connToId[conn] = connectionId

            val descriptor = handshake.resourceDescriptor ?: ""
            val isHostParam = descriptor.contains("role=host")
            val isLoopback = isLoopbackConnection(conn)

            safeSend(
                conn,
                JSONObject().apply {
                    put("type", "WELCOME")
                    put("connectionId", connectionId)
                    put("role", if (isHostParam && isLoopback) "host" else "guest")
                }
            )

            if (isHostParam && isLoopback) {
                promoteToHost(conn, connectionId)
            } else {
                guestSockets[connectionId] = conn
                hostSocket?.let { host ->
                    safeSend(
                        host,
                        JSONObject().apply {
                            put("type", "CLIENT_CONNECTED")
                            put("connectionId", connectionId)
                        }
                    )
                }
            }
        }

        override fun onMessage(conn: WebSocket, message: String) {
            val msg = try {
                JSONObject(message)
            } catch (_: Exception) {
                return
            }

            val connectionId = connToId[conn] ?: return
            val type = msg.optString("type", "")
            val isLoopback = isLoopbackConnection(conn)

            if (type == "REGISTER_HOST") {
                if (isLoopback) {
                    promoteToHost(conn, connectionId)
                } else {
                    safeSend(
                        conn,
                        JSONObject().apply {
                            put("type", "ERROR")
                            put("message", "Host registration only allowed from loopback.")
                        }
                    )
                }
                return
            }

            if (type == "FROM_HOST" && conn === hostSocket) {
                val target = msg.optString("to", "ALL")
                val payload = msg.opt("payload") ?: JSONObject.NULL
                val envelope = JSONObject().apply {
                    put("type", "FROM_HOST")
                    put("to", target)
                    put("payload", payload)
                }
                if (target == "ALL") {
                    for (guest in guestSockets.values) {
                        safeSend(guest, envelope)
                    }
                } else {
                    guestSockets[target]?.let { safeSend(it, envelope) }
                }
                return
            }

            // Guest message -> route strictly to Host
            if (conn !== hostSocket) {
                val payload = if (type == "TO_HOST") msg.opt("payload") ?: msg else msg
                val host = hostSocket
                if (host != null && host.isOpen) {
                    safeSend(
                        host,
                        JSONObject().apply {
                            put("type", "TO_HOST")
                            put("from", connectionId)
                            put("payload", payload)
                        }
                    )
                } else {
                    safeSend(
                        conn,
                        JSONObject().apply {
                            put("type", "ERROR")
                            put("message", "Host is not connected yet.")
                        }
                    )
                }
            }
        }

        override fun onClose(conn: WebSocket, code: Int, reason: String?, remote: Boolean) {
            val connectionId = connToId.remove(conn) ?: return
            if (conn === hostSocket) {
                hostSocket = null
                val disconnectNotice = JSONObject().apply { put("type", "HOST_DISCONNECTED") }
                for (guest in guestSockets.values) {
                    safeSend(guest, disconnectNotice)
                }
            } else if (guestSockets.remove(connectionId) != null) {
                hostSocket?.let { host ->
                    safeSend(
                        host,
                        JSONObject().apply {
                            put("type", "CLIENT_DISCONNECTED")
                            put("connectionId", connectionId)
                        }
                    )
                }
            }
        }

        override fun onError(conn: WebSocket?, ex: Exception?) {
            if (conn == null) {
                onStartError(ex)
            } else {
                Log.w(TAG, "WS client error", ex)
            }
        }

        private fun promoteToHost(conn: WebSocket, connectionId: String) {
            guestSockets.remove(connectionId)
            hostSocket = conn

            val ips = discoverLocalIpv4Addresses()
            safeSend(
                conn,
                JSONObject().apply {
                    put("type", "HOST_REGISTERED")
                    put("connectionId", connectionId)
                    put("ips", JSONArray(ips))
                    put("primaryIp", ips.firstOrNull() ?: "127.0.0.1")
                    put("httpPort", activeHttpPort)
                    put("wsPort", activeWsPort)
                }
            )

            for ((guestId, guestConn) in guestSockets.entries) {
                safeSend(
                    conn,
                    JSONObject().apply {
                        put("type", "CLIENT_CONNECTED")
                        put("connectionId", guestId)
                    }
                )
                safeSend(
                    guestConn,
                    JSONObject().apply {
                        put("type", "HOST_READY")
                    }
                )
            }
        }

        private fun isLoopbackConnection(conn: WebSocket): Boolean {
            val addr = conn.remoteSocketAddress?.address ?: return false
            if (addr.isLoopbackAddress) return true
            val ip = addr.hostAddress ?: return false
            return ip == "127.0.0.1" || ip == "::1" || ip == "::ffff:127.0.0.1" || ip == "0:0:0:0:0:0:0:1"
        }

        private fun safeSend(conn: WebSocket, json: JSONObject) {
            try {
                if (conn.isOpen) {
                    conn.send(json.toString())
                }
            } catch (_: Exception) {
            }
        }
    }
}

