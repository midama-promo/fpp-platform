# Cloudflare R2 CORS for FPP uploads

The application uploads artwork and MP3 files directly from the browser to the private R2 bucket using short-lived signed PUT URLs. The browser origin must therefore be allowed by the bucket's CORS policy.

In Cloudflare Dashboard, open **R2 → fpp-platform-files → Settings → CORS policy** and apply this policy (retain any other origins you actively use):

```json
[
  {
    "AllowedOrigins": [
      "http://localhost:3000",
      "https://fpp-platform.pages.dev",
      "https://fpp.midamapromo.co.za"
    ],
    "AllowedMethods": [
      "GET",
      "PUT"
    ],
    "AllowedHeaders": [
      "Content-Type"
    ],
    "ExposeHeaders": [
      "ETag"
    ],
    "MaxAgeSeconds": 3600
  }
]
```

The custom production origin `https://fpp.midamapromo.co.za` is essential. If it is missing, the browser can show a network/storage interruption even when the signed upload URL is valid.

After saving the CORS policy, reload the FPP site and retry an upload from a draft. Do not make the R2 bucket public. Keep using the authenticated upload-init and upload-complete endpoints.
