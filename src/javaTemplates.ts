export const JAVA_SERVER_CODE = `import com.sun.net.httpserver.*;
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

                String record = "Date: " + time + "\\n"
                        + "Name: " + data.getOrDefault("name", "") + "\\n"
                        + "Roll No: " + data.getOrDefault("rollNo", "") + "\\n"
                        + "Department: " + data.getOrDefault("department", "") + "\\n"
                        + "Category: " + data.getOrDefault("category", "") + "\\n"
                        + "Complaint: " + data.getOrDefault("message", "") + "\\n"
                        + "----------------------------------------\\n";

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
}`;

export const HTML_FORM_CODE = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Campus Grievance Desk</title>
  <link rel="stylesheet" href="/style.css" />
</head>
<body>
  <div class="card animate-box">
    <div class="top-row">
      <div>
        <h1>College Student Complaint Form</h1>
        <p class="subtitle">Submitted grievances are stored in your local laptop database.</p>
      </div>
      <button type="button" class="btn-outline no-print" onclick="window.print()">Print as PDF</button>
    </div>

    <form action="/submit" method="POST">
      <label>Student Name</label>
      <input type="text" name="name" placeholder="Enter your full name" required />

      <label>Roll Number</label>
      <input type="text" name="rollNo" placeholder="e.g. 23CS045" required />

      <label>Department</label>
      <select name="department" required>
        <option value="Computer Science">Computer Science</option>
        <option value="Electronics">Electronics</option>
        <option value="Mechanical">Mechanical</option>
        <option value="Civil">Civil</option>
        <option value="Commerce">Commerce</option>
      </select>

      <label>Complaint Category</label>
      <select name="category" required>
        <option value="Hostel & Mess">Hostel & Mess</option>
        <option value="Classroom & Lab">Classroom & Lab</option>
        <option value="Library & Wi-Fi">Library & Wi-Fi</option>
        <option value="Transport">Transport</option>
        <option value="Other">Other</option>
      </select>

      <label>Complaint Details</label>
      <textarea name="message" rows="4" placeholder="Describe your problem..." required></textarea>

      <div class="actions no-print">
        <button type="submit" class="btn">Submit Complaint</button>
        <a href="/records" class="btn-outline">View Database</a>
      </div>
    </form>
  </div>
</body>
</html>`;

export const CSS_ANIMATION_CODE = `body {
  font-family: Arial, sans-serif;
  background: #f5f3ef;
  color: #1c1917;
  margin: 0;
  padding: 40px 16px;
}

/* Smooth CSS Entrance Animation */
@keyframes fadeSlideUp {
  from {
    opacity: 0;
    transform: translateY(18px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

.animate-box {
  animation: fadeSlideUp 0.45s ease-out both;
}

.card {
  max-width: 600px;
  margin: 0 auto;
  background: #ffffff;
  border: 1px solid #e2ddd5;
  border-radius: 10px;
  padding: 28px;
}

.top-row {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 16px;
}

h1, h2 {
  margin-top: 0;
  color: #1e3a8a;
}

.subtitle {
  color: #57534e;
  font-size: 14px;
  margin-bottom: 20px;
}

label {
  display: block;
  font-size: 14px;
  font-weight: bold;
  margin: 14px 0 6px;
}

input, select, textarea {
  width: 100%;
  box-sizing: border-box;
  padding: 10px 12px;
  border: 1px solid #d6d3cd;
  border-radius: 6px;
  font-size: 14px;
  transition: border-color 0.2s, box-shadow 0.2s;
}

input:focus, select:focus, textarea:focus {
  outline: none;
  border-color: #1e3a8a;
  box-shadow: 0 0 0 3px rgba(30, 58, 138, 0.15);
}

.actions {
  margin-top: 20px;
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
}

.btn, .btn-outline {
  display: inline-block;
  padding: 10px 18px;
  border-radius: 6px;
  font-size: 14px;
  font-weight: bold;
  text-decoration: none;
  cursor: pointer;
  transition: transform 0.15s ease, background-color 0.15s ease;
}

.btn {
  background: #1e3a8a;
  color: #ffffff;
  border: none;
}

.btn:hover {
  background: #172554;
  transform: translateY(-2px);
}

.btn:active {
  transform: scale(0.98);
}

.btn-outline {
  background: #ffffff;
  border: 1px solid #d6d3cd;
  color: #1c1917;
}

pre {
  background: #f5f3ef;
  padding: 14px;
  border-radius: 6px;
  white-space: pre-wrap;
  font-size: 13px;
}

@media print {
  body { background: #ffffff; padding: 0; }
  .card { border: none; padding: 0; max-width: 100%; }
  .no-print { display: none !important; }
}`;
