import com.sun.net.httpserver.*;
import java.io.*;
import java.net.InetSocketAddress;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.*;

public class ComplaintServer {
    // Local database file saved directly in your laptop folder
    static final String DB_FILE = "laptop_complaints_db.txt";

    public static void main(String[] args) throws Exception {
        HttpServer server = HttpServer.create(new InetSocketAddress(8080), 0);

        // 1. Show the Student Complaint Form & CSS
        server.createContext("/", ex -> sendFile(ex, "index.html", "text/html"));
        server.createContext("/style.css", ex -> sendFile(ex, "style.css", "text/css"));

        // 2. Save submitted form directly into laptop database file
        server.createContext("/submit", ex -> {
            if ("POST".equalsIgnoreCase(ex.getRequestMethod())) {
                String body = new String(ex.getRequestBody().readAllBytes(), StandardCharsets.UTF_8);
                Map<String, String> data = parseForm(body);
                String time = LocalDateTime.now().format(DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm"));

                String record = "Date: " + time + "\n"
                        + "Name: " + data.getOrDefault("name", "") + "\n"
                        + "Roll No: " + data.getOrDefault("rollNo", "") + "\n"
                        + "Department: " + data.getOrDefault("department", "") + "\n"
                        + "Category: " + data.getOrDefault("category", "") + "\n"
                        + "Complaint: " + data.getOrDefault("message", "") + "\n"
                        + "----------------------------------------\n";

                try (FileWriter fw = new FileWriter(DB_FILE, true)) {
                    fw.write(record);
                }

                String reply = "<html><head><link rel='stylesheet' href='/style.css'></head>"
                        + "<body><div class='card animate-box'>"
                        + "<h2>Complaint Recorded</h2>"
                        + "<p>Your grievance has been saved to the local laptop database.</p>"
                        + "<div class='actions'>"
                        + "<a class='btn' href='/'>Submit Another</a>"
                        + "<a class='btn-outline' href='/records'>View Database</a>"
                        + "</div></div></body></html>";
                sendText(ex, reply, "text/html");
            }
        });

        // 3. View stored records & Print as PDF
        server.createContext("/records", ex -> {
            Path file = Path.of(DB_FILE);
            String content = Files.exists(file) ? Files.readString(file) : "No complaints saved yet.";
            String html = "<html><head><link rel='stylesheet' href='/style.css'></head>"
                    + "<body><div class='card animate-box'>"
                    + "<div class='top-row'><h2>Student Complaint Database</h2>"
                    + "<button class='btn no-print' onclick='window.print()'>Print as PDF</button></div>"
                    + "<pre>" + content.replace("<", "&lt;") + "</pre>"
                    + "<a class='btn-outline no-print' href='/'>Back to Form</a>"
                    + "</div></body></html>";
            sendText(ex, html, "text/html");
        });

        server.start();
        System.out.println("Server running! Open: http://localhost:8080");
    }

    static void sendFile(HttpExchange ex, String name, String type) throws IOException {
        byte[] bytes = Files.readAllBytes(Path.of(name));
        ex.getResponseHeaders().set("Content-Type", type + "; charset=UTF-8");
        ex.sendResponseHeaders(200, bytes.length);
        try (OutputStream os = ex.getResponseBody()) { os.write(bytes); }
    }

    static void sendText(HttpExchange ex, String text, String type) throws IOException {
        byte[] bytes = text.getBytes(StandardCharsets.UTF_8);
        ex.getResponseHeaders().set("Content-Type", type + "; charset=UTF-8");
        ex.sendResponseHeaders(200, bytes.length);
        try (OutputStream os = ex.getResponseBody()) { os.write(bytes); }
    }

    static Map<String, String> parseForm(String body) {
        Map<String, String> map = new HashMap<>();
        for (String pair : body.split("&")) {
            String[] kv = pair.split("=", 2);
            if (kv.length == 2) {
                map.put(URLDecoder.decode(kv[0], StandardCharsets.UTF_8),
                        URLDecoder.decode(kv[1], StandardCharsets.UTF_8));
            }
        }
        return map;
    }
}
