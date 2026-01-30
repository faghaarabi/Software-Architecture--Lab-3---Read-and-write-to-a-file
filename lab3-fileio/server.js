

const http = require("http");
const url = require("url");
const fs = require("fs");
const path = require("path");

class HttpResponse {
  constructor(res) {
    this.res = res;
  }

  send(statusCode, contentType, body) {
    this.res.writeHead(statusCode, { "Content-Type": contentType });
    this.res.end(body);
  }

  okText(body) {
    this.send(200, "text/plain; charset=utf-8", body);
  }

  badRequest(message) {
    this.send(400, "text/plain; charset=utf-8", `400 Bad Request: ${message}`);
  }

  notFound(name) {
    this.send(404, "text/plain; charset=utf-8", `404 Not Found: ${name}`);
  }

  serverError() {
    this.send(500, "text/plain; charset=utf-8", "500 Internal Server Error");
  }
}

class FileService {
  constructor(dataDir) {
    this.dataDir = dataDir;
    fs.mkdirSync(this.dataDir, { recursive: true }); //what does recursive do here?
  }


  resolveSafe(filename) {
    // Prevent path traversal like ../../etc/passwd
    const safeName = path.basename(filename);
    return path.join(this.dataDir, safeName);
  }

  appendLine(filename, text, cb) {
    const filePath = this.resolveSafe(filename);
    const line = text + "\n";
    fs.appendFile(filePath, line, "utf8", cb);
  }

  readAll(filename, cb) {
    const filePath = this.resolveSafe(filename);
    fs.readFile(filePath, "utf8", cb);
  }
}

class Lab3Handler {
  constructor(fileService) {
    this.fileService = fileService;
    this.WRITE_PATH = "/COMP4537/labs/3/writeFile/";
    this.READ_PREFIX = "/COMP4537/labs/3/readFile/";
    this.DEFAULT_FILE = "file.txt";
  }

  canHandle(reqPath) {
    return reqPath === this.WRITE_PATH || reqPath.startsWith(this.READ_PREFIX);
  }

  handle(req, parsedUrl, response) {
    const reqPath = parsedUrl.pathname;
    if (req.method === "GET" && reqPath === this.WRITE_PATH) {
      const text = parsedUrl.query.text;

      if (typeof text !== "string" || text.length === 0) {
        return response.badRequest("missing ?text=...");
      }

      this.fileService.appendLine(this.DEFAULT_FILE, text, (err) => {
        if (err) {
          console.error(err);
          return response.serverError();
        }
        return response.okText(`Appended to ${this.DEFAULT_FILE}: ${text}`);
      });
      return;
    }

    if (req.method === "GET" && reqPath.startsWith(this.READ_PREFIX)) {
      const requestedName = reqPath.slice(this.READ_PREFIX.length);

      if (!requestedName) {
        return response.badRequest("missing filename in URL");
      }

      this.fileService.readAll(requestedName, (err, data) => {
        if (err) {
          if (err.code === "ENOENT") {
            return response.notFound(path.basename(requestedName));
          }
          console.error(err);
          return response.serverError();
        }

        // Display in browser (not download)
        return response.okText(data);
      });
      return;
    }

    // If it reaches here, method/path not supported for this handler
    response.notFound(reqPath);
  }
}

class ServerApp {
  constructor(port, handler) {
    this.port = port;
    this.handler = handler;
    this.server = http.createServer(this.onRequest.bind(this));
  }

  onRequest(req, res) {
    const parsedUrl = url.parse(req.url, true);
    const response = new HttpResponse(res);

    if (this.handler.canHandle(parsedUrl.pathname)) {
      return this.handler.handle(req, parsedUrl, response);
    }

    // Default 404 for anything outside lab routes
    response.notFound(parsedUrl.pathname);
  }

  start() {
    this.server.listen(this.port, () => {
      console.log(`Server running on http://localhost:${this.port}`);
      console.log(
        `Write: http://localhost:${this.port}/COMP4537/labs/3/writeFile/?text=BCIT`
      );
      console.log(
        `Read : http://localhost:${this.port}/COMP4537/labs/3/readFile/file.txt`
      );
    });
  }
}

// --------- Bootstrapping (still OOP style) ----------
const PORT = process.env.PORT || 8888;
const DATA_DIR = path.join(__dirname, "data");

const fileService = new FileService(DATA_DIR);
const lab3Handler = new Lab3Handler(fileService);
const app = new ServerApp(PORT, lab3Handler);

app.start();
