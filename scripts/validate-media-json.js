const fs = require("fs");
const path = require("path");
const minimist = require("minimist");
const { requestResponse } = require("../includes/services/requestQueue");

const args = minimist(process.argv.slice(2), {
  boolean: ["no-network"],
  default: {
    timeout: 15000
  }
});

const projectRoot = path.resolve(__dirname, "..");
process.chdir(projectRoot);
const mediaDir = path.join(projectRoot, "img");
const disableNetworkChecks = args["no-network"] === true || args.network === false;
const useNetworkChecks = !disableNetworkChecks;

function normalizeContentType(contentType) {
  return String(contentType || "").split(";")[0].trim().toLowerCase();
}

function isMediaContentType(contentType) {
  const normalized = normalizeContentType(contentType);
  return normalized.startsWith("image/") || normalized.startsWith("video/") || normalized.startsWith("audio/");
}

async function validateRemoteUrl(fileName, url) {
  const response = await requestResponse(
    {
      method: "GET",
      url,
      responseType: "stream",
      timeout: Number(args.timeout),
      maxRedirects: 5
    },
    {
      label: `media-validator:${fileName}`,
      service: "media-validator",
      failOnStatus: false,
      retries: 1
    }
  );

  if (response.data && typeof response.data.destroy === "function") {
    response.data.destroy();
  }

  return {
    status: response.status,
    contentType: normalizeContentType(response.headers["content-type"]),
    host: new URL(url).host
  };
}

async function main() {
  const mediaFiles = fs.readdirSync(mediaDir).filter((fileName) => fileName.endsWith(".json"));
  const results = [];
  const host429 = new Map();
  let checkedUrls = 0;

  for (const fileName of mediaFiles) {
    const filePath = path.join(mediaDir, fileName);
    const report = {
      fileName,
      empty: false,
      invalidUrls: [],
      duplicateUrls: [],
      httpErrors: [],
      nonMediaResponses: [],
      rateLimitedHosts: []
    };

    let parsed;
    try {
      parsed = JSON.parse(fs.readFileSync(filePath, "utf8"));
    } catch (error) {
      report.invalidUrls.push(`JSON parse error: ${error.message}`);
      results.push(report);
      continue;
    }

    if (!Array.isArray(parsed) || parsed.length === 0) {
      report.empty = true;
      results.push(report);
      continue;
    }

    const seenUrls = new Set();
    const validUrls = [];

    for (const entry of parsed) {
      if (typeof entry !== "string" || !/^https?:\/\//i.test(entry.trim())) {
        report.invalidUrls.push(String(entry));
        continue;
      }

      const normalizedUrl = entry.trim();
      if (seenUrls.has(normalizedUrl)) {
        report.duplicateUrls.push(normalizedUrl);
        continue;
      }

      seenUrls.add(normalizedUrl);
      validUrls.push(normalizedUrl);
    }

    if (useNetworkChecks) {
      for (const url of validUrls) {
        checkedUrls += 1;
        try {
          const remote = await validateRemoteUrl(fileName, url);

          if (remote.status === 429) {
            host429.set(remote.host, (host429.get(remote.host) || 0) + 1);
            report.rateLimitedHosts.push(`${remote.host} (${url})`);
          } else if (remote.status < 200 || remote.status >= 300) {
            report.httpErrors.push(`${remote.status} ${url}`);
          } else if (!isMediaContentType(remote.contentType)) {
            report.nonMediaResponses.push(`${remote.contentType || "unknown"} ${url}`);
          }
        } catch (error) {
          report.httpErrors.push(`${error.message} ${url}`);
        }
      }
    }

    results.push(report);
  }

  console.log(`Da quet ${results.length} file JSON. URL da kiem tra: ${checkedUrls}.`);

  const problemReports = results.filter((report) => (
    report.empty ||
    report.invalidUrls.length ||
    report.duplicateUrls.length ||
    report.httpErrors.length ||
    report.nonMediaResponses.length ||
    report.rateLimitedHosts.length
  ));

  if (!problemReports.length) {
    console.log("Khong phat hien loi trong kho media JSON.");
  } else {
    for (const report of problemReports) {
      console.log(`\n[${report.fileName}]`);
      if (report.empty) console.log("- File rong");
      if (report.invalidUrls.length) console.log(`- URL khong hop le: ${report.invalidUrls.length}`);
      if (report.duplicateUrls.length) console.log(`- URL trung: ${report.duplicateUrls.length}`);
      if (report.httpErrors.length) console.log(`- Loi HTTP/request: ${report.httpErrors.length}`);
      if (report.nonMediaResponses.length) console.log(`- Link khong tra media: ${report.nonMediaResponses.length}`);
      if (report.rateLimitedHosts.length) console.log(`- Host bi 429: ${report.rateLimitedHosts.length}`);
    }
  }

  if (host429.size) {
    console.log("\nHost hay bi 429:");
    for (const [host, count] of [...host429.entries()].sort((a, b) => b[1] - a[1])) {
      console.log(`- ${host}: ${count}`);
    }
  }

  process.exit(0);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
