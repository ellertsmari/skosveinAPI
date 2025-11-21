import express from 'express';
import * as cheerio from 'cheerio';
import fetch from 'node-fetch';
import cors from 'cors';

const app = express();
const port = 3000;

// Enable CORS for all routes
app.use(cors());

// Helper function to find category info in the meta tree
function findCategoryInfo(categories, id, path = []) {
    if (!categories || !id) return null;

    for (const cat of categories) {
        // Check if this category matches
        if (cat.id === id) {
            return {
                name: cat.name,
                path: [...path, cat.name]
            };
        }
        
        // Recursively check subcategories
        if (cat.subcategories && cat.subcategories.length > 0) {
            const found = findCategoryInfo(cat.subcategories, id, [...path, cat.name]);
            if (found) return found;
        }
    }
    return null;
}

// Helper function to parse price string to number
function parsePrice(text) {
    if (!text) return 0;
    // Remove 'kr.', 'frá', dots (thousand separator) and whitespace
    const clean = text.replace(/kr\./i, '').replace(/frá/i, '').replace(/\./g, '').trim();
    return parseInt(clean, 10) || 0;
}

app.get('/test', (req, res) => {
    console.log('Test endpoint hit!');
    res.json({ status: 'ok' });
});

app.get('/search', async (req, res) => {
    console.log(`Received request for: ${req.query.q}`);
    const query = req.query.q;

    if (!query) {
        return res.status(400).json({ error: 'Missing query parameter "q"' });
    }

    const encodedQuery = encodeURIComponent(query);
    const url = `https://ja.is/vorur/results/?q=${encodedQuery}`;
    
    // Simplified options with timeout
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10000); // 10 second timeout
    
    const options = {
        "headers": {
            "User-Agent": "Mozilla/5.0 (X11; Linux x86_64; rv:145.0) Gecko/20100101 Firefox/145.0",
            "Accept": "application/json, text/plain, */*"
        },
        "method": "GET",
        "signal": controller.signal
    };

    try {
        console.log(`Fetching upstream URL: ${url}`);
        const response = await fetch(url, options);
        clearTimeout(timeout);
        
        console.log(`Response status: ${response.status}`);
        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
        }
        
        const data = await response.json();
        console.log(`Fetched data. Results count: ${data.results?.length}`);

        let results = [];

        // Parse the HTML in the results array
        if (data.results && Array.isArray(data.results)) {
            results = data.results.map(item => {
                // The HTML is in the 'template' property
                if (!item.template) return item;

                const $ = cheerio.load(item.template);
                
                // Extract details
                const title = $('.offer-product-title').text().trim();
                
                // Handle price extraction (check for discount price first)
                let priceText = $('.product-offer-page-discount-price').text().trim();
                if (!priceText) {
                    priceText = $('.product-offer-page-price').text().trim();
                }
                const price = parsePrice(priceText);

                const link = $('.offer-product-container').attr('href');
                const image = $('.offer-product-image').attr('src');
                const brand = $('.offer-product-brand').text().trim();
                const merchant = $('.product-offer-page-company-logo').attr('title') || $('.product-offer-page-company-logo').attr('alt');

                // Extract all data attributes from the main container
                const container = $('.offer-product-container');
                const categoryId = container.attr('data-event-product-category-id');
                
                // Construct clean URL (if relative) add
                const fullLink = link ? (link.startsWith('http') ? link : `https://ja.is${link}`) : null;

                // Find category info if ID exists
                let category = null;
                let targetGroup = null;
                if (categoryId && data.meta && data.meta.categories) {
                    const catInfo = findCategoryInfo(data.meta.categories, categoryId);
                    if (catInfo) {
                        category = catInfo.name;
                        
                        // Infer target group from category path
                        const fullPath = catInfo.path.join(' ').toLowerCase();
                        if (fullPath.includes('börn') || fullPath.includes('barna')) targetGroup = 'Börn';
                        else if (fullPath.includes('dömu') || fullPath.includes('konur')) targetGroup = 'Dömur';
                        else if (fullPath.includes('herra') || fullPath.includes('karla')) targetGroup = 'Herrar';
                        else if (fullPath.includes('gæludýr') || fullPath.includes('kattavörur') || fullPath.includes('hundavörur')) targetGroup = 'Gæludýr';
                    }
                }

                const verslun = brand || merchant;

                return {
                    id: item.key,
                    title,
                    price,
                    brand,
                    merchant,
                    verslun,
                    image,
                    link: fullLink,
                    category,
                    target_group: targetGroup
                };
            });
        }
        
        console.log(`Sending ${results.length} results`);
        return res.json(results);

    } catch (error) {
        console.error("Error fetching or parsing data:", error);
        if (error.name === 'AbortError') {
            return res.status(504).json({ error: 'Request timeout' });
        }
        return res.status(500).json({ error: 'Failed to fetch data', message: error.message });
    }
});

app.listen(port, () => {
    console.log(`Server running on http://localhost:${port}`);
});
