# Skorapi

A serverless API for searching products on ja.is

## Local Development

```bash
# Install dependencies
npm install

# Run Express server locally
npm run dev
```

Server will run on `http://localhost:3000`

## Netlify Deployment

### Option 1: Deploy via Netlify CLI

```bash
# Install Netlify CLI
npm install -g netlify-cli

# Login to Netlify
netlify login

# Deploy
netlify deploy --prod
```

### Option 2: Deploy via Git

1. Push this repo to GitHub
2. Go to [Netlify](https://app.netlify.com)
3. Click "Add new site" > "Import an existing project"
4. Connect to your GitHub repo
5. Netlify will auto-detect the settings from `netlify.toml`
6. Click "Deploy"

## API Usage

### Endpoint
```
GET /.netlify/functions/search?q=YOUR_SEARCH_TERM
```

### Example
```javascript
fetch('https://your-site.netlify.app/.netlify/functions/search?q=skógjafir')
  .then(res => res.json())
  .then(data => console.log(data));
```

### Response
```json
[
  {
    "id": 12345,
    "title": "Product Name",
    "price": 1990,
    "brand": "Brand Name",
    "merchant": "Store Name",
    "verslun": "Brand or Store",
    "image": "https://...",
    "link": "https://ja.is/...",
    "category": "Category Name",
    "target_group": "Börn"
  }
]
```
