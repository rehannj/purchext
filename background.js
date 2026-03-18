function extractJSessionIdFromCookieHeader(cookieHeaderValue) {
    if (typeof cookieHeaderValue !== "string" || !cookieHeaderValue) return "";
    const match = cookieHeaderValue.match(/(?:^|;\s*)JSESSIONID=([^;]+)/i);
    return match ? match[1] : "";
}

// Capture JSESSIONID from outgoing request headers and keep it in storage
// so content scripts can read it reliably.
chrome.webRequest.onBeforeSendHeaders.addListener(
    function (details) {
        const headers = details.requestHeaders || [];
        for (const header of headers) {
            if (String(header.name || "").toLowerCase() !== "cookie") continue;
            const jsessionid = extractJSessionIdFromCookieHeader(header.value || "");
            if (!jsessionid) continue;
            chrome.storage.local.set({ JSESSIONID: jsessionid });
            break;
        }
        return { requestHeaders: headers };
    },
    {
        urls: [
            "https://taacaa.jp/*",
            "https://purchase.datawise.pk/*",
            "https://invoice.njpurchase.com/*",
            "http://127.0.0.1:8000/*",
        ],
    },
    ["requestHeaders", "extraHeaders"]
);

chrome.runtime.onMessage.addListener(function (request, sender, sendResponse) {
    if (request.action === "getCookies" && request.domain) {
        chrome.cookies.getAll({ domain: request.domain }, function (cookies) {
            sendResponse(cookies); // Send only cookies for the requested domain
        });
        return true; // Keeps sendResponse active for async call
    }

    if (request.action === "downloadImages" && Array.isArray(request.urls)) {
        const urls = request.urls.filter((u) => typeof u === "string" && u.trim() !== "");
        const chassis = (request.chassis || "tcweb").toString().replace(/[^a-zA-Z0-9_-]/g, "_");

        if (!urls.length) {
            sendResponse({ success: false, message: "No image URLs provided." });
            return false;
        }

        (async () => {
            let completed = 0;
            let failed = 0;
            const failedUrls = [];

            for (let i = 0; i < urls.length; i += 1) {
                const url = urls[i];
                try {
                    const response = await fetch(url, { credentials: "include" });
                    const contentType = (response.headers.get("content-type") || "").toLowerCase();

                    // If response is HTML/login page, skip so it doesn't save as .htm
                    if (!response.ok || !contentType.startsWith("image/")) {
                        failed += 1;
                        failedUrls.push(url);
                        continue;
                    }

                    const blob = await response.blob();
                    const ext = getExtensionFromMime(contentType);
                    const filename = `tcweb/${chassis}/${String(i + 1).padStart(2, "0")}.${ext}`;
                    const blobUrl = URL.createObjectURL(blob);

                    const downloadId = await new Promise((resolve) => {
                        chrome.downloads.download(
                            {
                                url: blobUrl,
                                filename,
                                conflictAction: "uniquify",
                                saveAs: false,
                            },
                            (id) => resolve(id)
                        );
                    });

                    setTimeout(() => URL.revokeObjectURL(blobUrl), 30000);

                    if (chrome.runtime.lastError || typeof downloadId === "undefined") {
                        failed += 1;
                        failedUrls.push(url);
                    } else {
                        completed += 1;
                    }
                } catch (e) {
                    failed += 1;
                    failedUrls.push(url);
                }
            }

            sendResponse({
                success: completed > 0,
                completed,
                failed,
                total: urls.length,
                failed_urls: failedUrls,
            });
        })();

        return true; // async sendResponse
    }
});

function getExtensionFromMime(contentType) {
    if (contentType.includes("jpeg") || contentType.includes("jpg")) return "jpg";
    if (contentType.includes("png")) return "png";
    if (contentType.includes("gif")) return "gif";
    if (contentType.includes("webp")) return "webp";
    if (contentType.includes("bmp")) return "bmp";
    if (contentType.includes("svg")) return "svg";
    return "jpg";
}
