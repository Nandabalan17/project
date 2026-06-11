# Certificate Verification Portal

A responsive certificate verification frontend connected to a Node.js API and a JSON file database.

## Folder Structure

```text
certificate-portal/
|-- backend .json       # Real certificate records and Cloudinary links
|-- server.js           # Node API and static frontend server
|-- package.json        # Project metadata and npm scripts
|-- index.html          # Frontend markup
|-- style.css           # Frontend styles
|-- script.js           # Frontend API integration
`-- README.md            # Setup and usage instructions
```

## Installation

1. Open a terminal in this folder.
2. Start the server:

   ```bash
   node server.js
   ```

3. Open `http://localhost:3000` in a browser. Do not open `index.html` directly.
4. Try participant names `Nanda`, `Aravind`, `Arun`, or `Sathya`.

## API

### Search certificates by name

```http
GET /api/certificates?name=:participantName
```

Example:

```http
GET http://localhost:3000/api/certificates?name=Nanda
```

### Get a certificate by ID

```http
GET /api/certificate/:certificateId
```

Example:

```http
GET http://localhost:3000/api/certificate/CERT001
```

Success response:

```json
{
  "success": true,
  "certificate": {
    "certificateId": "CERT001",
    "name": "Nanda",
    "pdfUrl": "https://collection.cloudinary.com/di2ahd7ma/e6d4e47527d73a9ff1087abcfc849a90"
  }
}
```

Not-found response:

```json
{
  "success": false,
  "message": "No certificate found for ID CERT999."
}
```

## Adding Certificates

Add records to `backend .json` using this structure:

```json
{
  "certificateId": "CERT004",
  "name": "Certificate Holder",
  "pdfUrl": "https://example.com/certificate.pdf",
  "previewImage": "certificates/cert004.png"
}
```

Certificate IDs should be unique. The server reloads `backend .json` for every lookup, so record changes are available without restarting.

## Preview and Download

The frontend previews certificates inside the page with:

```http
GET /api/certificate/:certificateId/preview
```

The download button uses:

```http
GET /api/certificate/:certificateId/download
```

For clean preview/download behavior, add a direct image or PDF URL to `previewImage`, or place certificate screenshots in a local folder such as `certificates/` and reference them as `certificates/cert001.png`.

## LinkedIn Sharing

The LinkedIn button opens a share-post URL for:

```http
/share/:certificateId
```

That share page includes Open Graph metadata so LinkedIn can show the certificate screenshot as the post preview image. LinkedIn must be able to access the URL publicly, so image previews work after deploying the portal to a public domain. On local `localhost`, the portal can open the share dialog, but LinkedIn cannot scrape local images.
