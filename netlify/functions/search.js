import * as cheerio from 'cheerio';
import fetch from 'node-fetch';

// Helper function to find category info in the meta tree
function findCategoryInfo(categories, id, path = []) {
    if (!categories || !id) return null;

    for (const cat of categories) {
        if (cat.id === id) {
            return {
                name: cat.name,
                path: [...path, cat.name]
            };
        }
        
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
    const clean = text.replace(/kr\./i, '').replace(/frá/i, '').replace(/\./g, '').trim();
    return parseInt(clean, 10) || 0;
}

export async function handler(event, context) {
    // Enable CORS
    const headers = {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Headers': 'Content-Type',
        'Access-Control-Allow-Methods': 'GET, OPTIONS',
        'Content-Type': 'application/json'
    };

    // Handle preflight requests
    if (event.httpMethod === 'OPTIONS') {
        return {
            statusCode: 200,
            headers,
            body: ''
        };
    }

    const query = event.queryStringParameters?.q;

    if (!query) {
        return {
            statusCode: 400,
            headers,
            body: JSON.stringify({ error: 'Missing query parameter "q"' })
        };
    }

    const encodedQuery = encodeURIComponent(query);
    const url = `https://ja.is/vorur/results/?q=${encodedQuery}`;
    
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10000);
    
    const options = {
        "headers": {
            "User-Agent": "Mozilla/5.0 (X11; Linux x86_64; rv:145.0) Gecko/20100101 Firefox/145.0",
            "Accept": "application/json, text/plain, */*"
        },
        "method": "GET",
        "signal": controller.signal
    };

    try {
        const response = await fetch(url, options);
        clearTimeout(timeout);
        
        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
        }
        
        const data = await response.json();

        let results = [];

        if (data.results && Array.isArray(data.results)) {
            results = data.results.map(item => {
                if (!item.template) return item;

                const $ = cheerio.load(item.template);
                
                const title = $('.offer-product-title').text().trim();
                
                let priceText = $('.product-offer-page-discount-price').text().trim();
                if (!priceText) {
                    priceText = $('.product-offer-page-price').text().trim();
                }
                const price = parsePrice(priceText);

                const link = $('.offer-product-container').attr('href');
                const image = $('.offer-product-image').attr('src');
                const brand = $('.offer-product-brand').text().trim();
                const merchant = $('.product-offer-page-company-logo').attr('title') || $('.product-offer-page-company-logo').attr('alt');

                const container = $('.offer-product-container');
                const categoryId = container.attr('data-event-product-category-id');
                
                const fullLink = link ? (link.startsWith('http') ? link : `https://ja.is${link}`) : null;

                let category = null;
                let targetGroup = null;
                if (categoryId && data.meta && data.meta.categories) {
                    const catInfo = findCategoryInfo(data.meta.categories, categoryId);
                    if (catInfo) {
                        category = catInfo.name;
                        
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
        
        return {
            statusCode: 200,
            headers,
            body: JSON.stringify(results)
        };

    } catch (error) {
        console.error("Error:", error);
        if (error.name === 'AbortError') {
            return {
                statusCode: 504,
                headers,
                body: JSON.stringify({ error: 'Request timeout' })
            };
        }
        return {
            statusCode: 500,
            headers,
            body: JSON.stringify({ error: 'Failed to fetch data', message: error.message })
        };
    }
}

