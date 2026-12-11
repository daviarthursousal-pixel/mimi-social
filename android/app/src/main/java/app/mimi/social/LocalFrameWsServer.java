package app.mimi.social;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Base64;
import java.util.concurrent.CopyOnWriteArrayList;

/**
 * Lightweight RFC 6455 WebSocket server bound strictly to 127.0.0.1
 * for streaming binary JPEG screen-capture frames to the local WebView.
 */
final class LocalFrameWsServer {
    private static final String WS_MAGIC = "258EAFA5-E914-47D6-95AB-C5B653593372";

    private ServerSocket serverSocket;
    private Thread acceptThread;
    private volatile boolean running = false;
    private volatile byte[] lastFrame = null;
    private final CopyOnWriteArrayList<ClientSession> clients = new CopyOnWriteArrayList<>();

    static final class ClientSession {
        final Socket socket;
        final OutputStream out;
        final Object writeLock = new Object();

        ClientSession(Socket socket, OutputStream out) {
            this.socket = socket;
            this.out = out;
        }
    }

    int start() throws IOException {
        if (running && serverSocket != null && !serverSocket.isClosed()) {
            return serverSocket.getLocalPort();
        }
        serverSocket = new ServerSocket(0, 8, InetAddress.getByName("127.0.0.1"));
        running = true;
        int port = serverSocket.getLocalPort();

        acceptThread = new Thread(() -> {
            while (running && serverSocket != null && !serverSocket.isClosed()) {
                try {
                    Socket client = serverSocket.accept();
                    client.setTcpNoDelay(true);
                    Thread t = new Thread(() -> handleClient(client), "MimiWsClient");
                    t.setDaemon(true);
                    t.start();
                } catch (IOException ignored) {
                    if (!running) break;
                }
            }
        }, "MimiWsAccept");
        acceptThread.setDaemon(true);
        acceptThread.start();
        return port;
    }

    void stop() {
        running = false;
        lastFrame = null;
        for (ClientSession session : clients) {
            try {
                session.socket.close();
            } catch (IOException ignored) {
            }
        }
        clients.clear();
        if (serverSocket != null) {
            try {
                serverSocket.close();
            } catch (IOException ignored) {
            }
            serverSocket = null;
        }
    }

    void broadcastFrame(byte[] jpegBytes) {
        if (!running || jpegBytes == null || jpegBytes.length == 0) return;
        lastFrame = jpegBytes;
        sendBytesToAll(jpegBytes);
    }

    void broadcastLastFrame() {
        byte[] frame = lastFrame;
        if (running && frame != null && frame.length > 0) {
            sendBytesToAll(frame);
        }
    }

    private void sendBytesToAll(byte[] payload) {
        if (clients.isEmpty()) return;
        byte[] packet = encodeBinaryFrame(payload);
        for (ClientSession session : clients) {
            try {
                synchronized (session.writeLock) {
                    session.out.write(packet);
                    session.out.flush();
                }
            } catch (IOException e) {
                clients.remove(session);
                try {
                    session.socket.close();
                } catch (IOException ignored) {
                }
            }
        }
    }

    private void handleClient(Socket socket) {
        ClientSession session = null;
        try {
            InputStream in = socket.getInputStream();
            OutputStream out = socket.getOutputStream();

            String headers = readHttpHeaders(in);
            if (headers == null) {
                socket.close();
                return;
            }

            String wsKey = extractHeader(headers, "Sec-WebSocket-Key");
            if (wsKey == null) {
                socket.close();
                return;
            }

            String accept = computeAcceptKey(wsKey.trim());
            String response =
                    "HTTP/1.1 101 Switching Protocols\r\n" +
                    "Upgrade: websocket\r\n" +
                    "Connection: Upgrade\r\n" +
                    "Sec-WebSocket-Accept: " + accept + "\r\n\r\n";
            out.write(response.getBytes(StandardCharsets.US_ASCII));
            out.flush();

            session = new ClientSession(socket, out);
            clients.add(session);

            byte[] cached = lastFrame;
            if (cached != null) {
                synchronized (session.writeLock) {
                    out.write(encodeBinaryFrame(cached));
                    out.flush();
                }
            }

            // Read incoming WebSocket control frames until client disconnects
            while (running && !socket.isClosed()) {
                int b0 = in.read();
                if (b0 < 0) break;
                int b1 = in.read();
                if (b1 < 0) break;

                int opcode = b0 & 0x0F;
                boolean masked = (b1 & 0x80) != 0;
                long len = b1 & 0x7F;
                if (len == 126) {
                    int h = in.read();
                    int l = in.read();
                    if (h < 0 || l < 0) break;
                    len = ((h & 0xFF) << 8) | (l & 0xFF);
                } else if (len == 127) {
                    len = 0;
                    for (int i = 0; i < 8; i++) {
                        int b = in.read();
                        if (b < 0) {
                            len = -1;
                            break;
                        }
                        len = (len << 8) | (b & 0xFF);
                    }
                    if (len < 0) break;
                }

                byte[] mask = new byte[4];
                if (masked && readFully(in, mask) < 4) break;
                if (len > 1024 * 1024) break;

                byte[] data = new byte[(int) len];
                if (len > 0 && readFully(in, data) < len) break;
                if (masked) {
                    for (int i = 0; i < data.length; i++) {
                        data[i] ^= mask[i % 4];
                    }
                }

                if (opcode == 0x8) {
                    break;
                } else if (opcode == 0x9) {
                    // Pong response
                    byte[] pong = encodeFrame((byte) 0x8A, data);
                    synchronized (session.writeLock) {
                        out.write(pong);
                        out.flush();
                    }
                }
            }
        } catch (Exception ignored) {
        } finally {
            if (session != null) {
                clients.remove(session);
            }
            try {
                socket.close();
            } catch (IOException ignored) {
            }
        }
    }

    private static int readFully(InputStream in, byte[] buf) throws IOException {
        int off = 0;
        while (off < buf.length) {
            int n = in.read(buf, off, buf.length - off);
            if (n < 0) break;
            off += n;
        }
        return off;
    }

    private static String readHttpHeaders(InputStream in) throws IOException {
        ByteArrayOutputStream baos = new ByteArrayOutputStream();
        int state = 0;
        int b;
        while (baos.size() < 16384 && (b = in.read()) != -1) {
            baos.write(b);
            if ((state == 0 && b == '\r') || (state == 2 && b == '\r')) state++;
            else if ((state == 1 && b == '\n') || (state == 3 && b == '\n')) state++;
            else state = (b == '\r') ? 1 : 0;
            if (state == 4) {
                return baos.toString(StandardCharsets.US_ASCII.name());
            }
        }
        return null;
    }

    private static String extractHeader(String headers, String name) {
        String target = name.toLowerCase() + ":";
        String[] lines = headers.split("\r\n");
        for (String line : lines) {
            if (line.toLowerCase().startsWith(target)) {
                return line.substring(target.length()).trim();
            }
        }
        return null;
    }

    private static String computeAcceptKey(String key) throws Exception {
        MessageDigest md = MessageDigest.getInstance("SHA-1");
        byte[] digest = md.digest((key + WS_MAGIC).getBytes(StandardCharsets.US_ASCII));
        return Base64.getEncoder().encodeToString(digest);
    }

    private static byte[] encodeBinaryFrame(byte[] payload) {
        return encodeFrame((byte) 0x82, payload);
    }

    private static byte[] encodeFrame(byte headerByte, byte[] payload) {
        int len = payload.length;
        byte[] frame;
        int offset;
        if (len <= 125) {
            frame = new byte[2 + len];
            frame[0] = headerByte;
            frame[1] = (byte) len;
            offset = 2;
        } else if (len <= 65535) {
            frame = new byte[4 + len];
            frame[0] = headerByte;
            frame[1] = 126;
            frame[2] = (byte) ((len >> 8) & 0xFF);
            frame[3] = (byte) (len & 0xFF);
            offset = 4;
        } else {
            frame = new byte[10 + len];
            frame[0] = headerByte;
            frame[1] = 127;
            long l = len;
            for (int i = 0; i < 8; i++) {
                frame[9 - i] = (byte) (l & 0xFF);
                l >>= 8;
            }
            offset = 10;
        }
        System.arraycopy(payload, 0, frame, offset, len);
        return frame;
    }
}
