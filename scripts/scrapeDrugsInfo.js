import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { cert, getApps, initializeApp } from "firebase-admin/app";
import { FieldValue, getFirestore, initializeFirestore } from "firebase-admin/firestore";
import fetch from "node-fetch";
import * as cheerio from "cheerio";

const projectRoot = path.resolve(path.dirname(fileURLToPath(
    import.meta.url)), "..");
const COLLECTION = "medicines";
const BASE_URL = "https://drugsinfo.pk";
const SEARCH_URL = "https://drugsinfo.pk/search";
const DELAY_MS = 1500; // delay between requests to avoid getting blocked
const BATCH_SIZE = 100; // firestore batch size
const MAX_PAGES = 100; // total pages on the site

function wait(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

function initFirestore() {
    if (getApps().length) return getFirestore();
    const serviceAccountPath = path.resolve(
        projectRoot,
        process.env.FIREBASE_SERVICE_ACCOUNT_PATH || "./firebase-service-account.json",
    );
    if (!fs.existsSync(serviceAccountPath)) {
        throw new Error("Firebase service account not found at " + serviceAccountPath);
    }
    const serviceAccount = JSON.parse(fs.readFileSync(serviceAccountPath, "utf8"));
    const app = initializeApp({ credential: cert(serviceAccount) });
    return initializeFirestore(app, { preferRest: true });
}

async function fetchPage(url, retries = 3) {
    for (let attempt = 1; attempt <= retries; attempt++) {
        try {
            const res = await fetch(url, {
                headers: {
                    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0.0.0 Safari/537.36",
                    "Accept": "text/html,application/xhtml+xml",
                    "Accept-Language": "en-US,en;q=0.9",
                },
                timeout: 15000,
            });
            if (!res.ok) throw new Error("HTTP " + res.status);
            return await res.text();
        } catch (err) {
            if (attempt === retries) throw err;
            console.warn("Retrying " + url + " (attempt " + attempt + ")...");
            await wait(DELAY_MS * attempt);
        }
    }
}

async function getDrugUrls(page) {
    const url = page === 1 ? SEARCH_URL : SEARCH_URL + "?page=" + page;
    const html = await fetchPage(url);
    const $ = cheerio.load(html);
    const urls = [];
    $("a[href^='/drugs/']").each((_, el) => {
        const href = $(el).attr("href");
        if (href && !urls.includes(BASE_URL + href)) {
            urls.push(BASE_URL + href);
        }
    });
    return urls;
}

async function scrapeDrug(url) {
    const html = await fetchPage(url);
    const $ = cheerio.load(html);

    const name = $("h1").first().text().trim();
    if (!name) return null;

    const slug = url.split("/drugs/")[1];

    let generic = "";
    $("a[href^='/molecules/']").each((_, el) => {
        if (!generic) generic = $(el).text().trim();
    });

    let manufacturer = "";
    $("a[href^='/companies/']").each((_, el) => {
        if (!manufacturer) manufacturer = $(el).text().trim();
    });

    let category = "";
    $("a[href^='/categories/']").each((_, el) => {
        const text = $(el).text().trim();
        if (text && !category) category = text;
    });

    let form = "";
    let route = "";
    const metaText = $("body").text();

    const formMatch = metaText.match(/Form\s*[:\s]+([A-Za-z]+)/);
    if (formMatch) form = formMatch[1].trim();

    const routeMatch = metaText.match(/Route\s*[:\s]+([A-Za-z]+)/);
    if (routeMatch) route = routeMatch[1].trim();

    let price = null;
    const priceMatch = metaText.match(/PKR\s*([\d,]+(?:\.\d+)?)/);
    if (priceMatch) {
        price = parseFloat(priceMatch[1].replace(/,/g, ""));
    }

    const uses = [];
    $("h2, h3").each((_, el) => {
        const heading = $(el).text().trim().toLowerCase();
        if (heading.includes("indication") || heading.includes("used for")) {
            $(el).next("ul").find("li").each((_, li) => {
                const text = $(li).text().trim();
                if (text) uses.push(text);
            });
        }
    });

    const sideEffects = [];
    $("h2, h3").each((_, el) => {
        const heading = $(el).text().trim().toLowerCase();
        if (heading.includes("side effect")) {
            $(el).next("p, ul").find("li").each((_, li) => {
                const text = $(li).text().trim();
                if (text) sideEffects.push(text);
            });
            const para = $(el).next("p").text().trim();
            if (para && sideEffects.length === 0) sideEffects.push(para);
        }
    });

    const alternatives = [];
    $("a[href^='/drugs/']").each((_, el) => {
        const href = $(el).attr("href");
        const text = $(el).text().trim();
        if (href && text && href !== "/drugs/" + slug && text !== name) {
            if (!alternatives.includes(text)) {
                alternatives.push(text);
            }
        }
    });

    return {
        name,
        slug,
        generic: generic || "",
        manufacturer: manufacturer || "",
        category: category || "",
        form: form || "",
        route: route || "",
        price: price || null,
        uses: uses.slice(0, 10),
        sideEffects: sideEffects.slice(0, 10),
        alternatives: alternatives.slice(0, 20),
        sourceUrl: url,
        source: "drugsinfo.pk",
        importedAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
    };
}

async function saveBatch(db, medicines) {
    const batch = db.batch();
    for (const medicine of medicines) {
        const ref = db.collection(COLLECTION).doc("DI-" + medicine.slug);
        batch.set(ref, medicine, { merge: true });
    }
    await batch.commit();
}

async function loadProgress() {
    const progressFile = path.resolve(projectRoot, "./data/drugsinfo_progress.json");
    if (fs.existsSync(progressFile)) {
        return JSON.parse(fs.readFileSync(progressFile, "utf8"));
    }
    return { lastPage: 0, importedCount: 0, failedUrls: [] };
}

async function saveProgress(progress) {
    const progressFile = path.resolve(projectRoot, "./data/drugsinfo_progress.json");
    fs.writeFileSync(progressFile, JSON.stringify(progress, null, 2));
}

async function main() {
    console.log("Initializing Firestore...");
    const db = initFirestore();

    const progress = await loadProgress();
    console.log("Resuming from page " + (progress.lastPage + 1));
    console.log("Already imported: " + progress.importedCount);

    let totalImported = progress.importedCount;
    let totalFailed = progress.failedUrls.length;

    for (let page = progress.lastPage + 1; page <= MAX_PAGES; page++) {
        console.log("\nPage " + page + "/" + MAX_PAGES + "...");

        let drugUrls = [];
        try {
            drugUrls = await getDrugUrls(page);
            console.log("Found " + drugUrls.length + " drugs on page " + page);
        } catch (err) {
            console.error("Failed to fetch page " + page + ": " + err.message);
            await wait(DELAY_MS * 3);
            continue;
        }

        const medicines = [];
        for (const url of drugUrls) {
            try {
                await wait(DELAY_MS);
                const medicine = await scrapeDrug(url);
                if (medicine && medicine.name) {
                    medicines.push(medicine);
                    process.stdout.write(".");
                }
            } catch (err) {
                process.stdout.write("x");
                progress.failedUrls.push(url);
                totalFailed++;
            }
        }

        if (medicines.length > 0) {
            try {
                for (let i = 0; i < medicines.length; i += BATCH_SIZE) {
                    await saveBatch(db, medicines.slice(i, i + BATCH_SIZE));
                }
                totalImported += medicines.length;
                console.log("\nSaved " + medicines.length + " medicines. Total: " + totalImported);
            } catch (err) {
                console.error("Failed to save batch: " + err.message);
            }
        }

        progress.lastPage = page;
        progress.importedCount = totalImported;
        await saveProgress(progress);

        await wait(DELAY_MS);
    }

    console.log("\n=== SCRAPING COMPLETE ===");
    console.log("Total imported: " + totalImported);
    console.log("Total failed: " + totalFailed);

    if (progress.failedUrls.length > 0) {
        console.log("Failed URLs saved to data/drugsinfo_progress.json");
    }
}

main().catch((err) => {
    console.error("Scraper failed:", err.message);
    process.exitCode = 1;
});