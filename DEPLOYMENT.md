# Deploying DIVELORA

How to put the site live. One Node.js process serves everything: the storefront, the admin panel and the API.

## What you need before starting

| Item | Notes |
|---|---|
| Domain name | e.g. `divelora.com`, with access to its DNS settings |
| A server or app host | See *Hosting options* below |
| MySQL database | The current one is the shared AWS RDS instance (`lms_management`), with tables prefixed `Divalora_`. **Recommended:** a dedicated database before taking orders. See *Moving to a dedicated database* |
| HTTPS | Provided by the host, or by Caddy / Nginx + Let's Encrypt |
| Optional: email (SMTP) | Turns on CRM alerts and the morning summary |
| Optional: S3 / Cloudflare R2 bucket | Needed if the host's disk is temporary (Render, Railway, containers) |

## Hosting options

1. **AWS Lightsail or EC2 in Mumbai (`ap-south-1`).** Recommended. It's in the same region as the database, so it's fastest. Run with `npm start` under `pm2` or `systemd`, behind Caddy or Nginx. Uploads can stay on the server's disk (`STORAGE_DRIVER=local`). Back up that folder.
2. **Render / Railway / Fly.io.** Deploy the `Dockerfile`. Their disks are temporary unless you attach a volume, so either mount a volume at `/data/uploads` or use `STORAGE_DRIVER=s3` with Cloudflare R2.
3. **Any Docker host.** `docker build -t divelora . && docker run -p 4001:4001 --env-file server/.env -v divelora-uploads:/data/uploads divelora`.

> The Dockerfile has not been test-built yet (Docker wasn't available on the development machine). Build it once locally or on the host before relying on it.

## Step by step (option 1: a plain server)

```bash
# 1. Get the code onto the server, then:
cp server/.env.example server/.env      # fill it in (see below)
npm run build:prod                      # installs, builds the site, updates the DB, optimises images
npm start                               # or: pm2 start npm --name divelora -- start
```

Required values in `server/.env` for production:

```
NODE_ENV=production
SITE_URL=https://divelora.com          # exact public address, https
TRUST_PROXY=1                          # behind Caddy/Nginx/a load balancer
JWT_SECRET=<48+ random characters>     # the server refuses to start if this is short
DB_HOST / DB_USER / DB_PASSWORD / DB_NAME
```

Reverse proxy, Caddy example (HTTPS certificates are automatic):

```
divelora.com, www.divelora.com {
  encode gzip
  reverse_proxy 127.0.0.1:4001
}
```

Point the domain's DNS `A` record at the server's IP address.

## After it's live: checklist

- [ ] `https://divelora.com/api/health` returns `{"status":"ok"}`
- [ ] Open a product page and share it on WhatsApp. The preview should show the bag's photo and name.
- [ ] Sign in at `/admin` and change every staff password (they were shared in chat during development)
- [ ] **Admin → Store settings:** WhatsApp number, customer-care email and phone, social links, business name, address and GSTIN, shipping and returns values, Google Analytics ID
- [ ] Submit a test enquiry and check it appears in **Contacts**, then delete it
- [ ] Google Search Console: verify the domain and submit `https://divelora.com/sitemap.xml`
- [ ] Uptime monitor (e.g. UptimeRobot, free) on `https://divelora.com/api/health`
- [ ] Turn on automated snapshots for the database (RDS: *Automated backups*, 7+ days)
- [ ] Schedule `npm run backup --prefix server` daily (cron), and back up the uploads folder or bucket

## Database migrations

Schema changes are versioned files in `server/src/db/migrations/`, applied in order and recorded in `Divalora_migrations`. `npm run build:prod` runs them. Check with `npm run migrate --prefix server -- status`. **Take a backup (`npm run backup --prefix server`) before deploying a release that adds a migration.**

## Customer sign-in options

- **Email + password:** always on. Password-reset emails need SMTP.
- **Mobile OTP:** set `MSG91_AUTH_KEY` and `MSG91_OTP_TEMPLATE_ID`. Indian SMS needs a DLT-registered template containing `##OTP##`. Without them, phone sign-in is hidden in production. In development, the code is printed in the server log.
- **Google:** set `GOOGLE_CLIENT_ID` (Google Cloud Console → OAuth client → Web application, with your `SITE_URL` as an authorised JavaScript origin).

## Payments & shipping (Phase 4)

- **Razorpay:** set `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` (start with `rzp_test_` keys), and in Razorpay → Webhooks add `https://<domain>/api/webhooks/razorpay` with the events `payment.captured` and `payment.failed`, then set `RAZORPAY_WEBHOOK_SECRET`. Do a real test payment and a refund before switching to live keys.
- **Development test gateway:** without Razorpay keys, development shows a "Test payment" window. It is always disabled when `NODE_ENV=production`.
- **Shiprocket:** create an API user (Settings → API), set `SHIPROCKET_EMAIL`, `SHIPROCKET_PASSWORD` and `SHIPROCKET_PICKUP_LOCATION` (exactly as named in Shiprocket), and add the tracking webhook `https://<domain>/api/webhooks/shiprocket` with the token you set in `SHIPROCKET_WEBHOOK_TOKEN`. The integration follows Shiprocket's published API but hasn't been run against a real account. Book one test shipment first.
- **Store settings → Checkout / GST / Parcel:** set the COD limit, GST rate, HSN code, registered state, invoice prefix, pickup PIN code and box size. **Have your accountant confirm the GST rate and HSN code.**
- Products must be priced in **INR** to be bought online. Others can still be ordered through "Request this order".

## Uploaded images

- New uploads are automatically converted to WebP at 400, 800 and 1600 px, plus a compressed JPEG fallback.
- Photos copied into `public/products/<slug>/` by hand: run `npm run images:optimize --prefix server` afterwards.
- Images uploaded in Admin → Website → Image library are stored under `content/` (locally `public/content/`). Back this folder up with the others.
- Moving from `local` to `s3`: upload the `public/products`, `public/banners` and `public/content` folders to the bucket keeping the same paths, then set `STORAGE_DRIVER=s3`, `S3_*` and `MEDIA_BASE_URL`.
- The home page banner video is 7 MB. Re-export it at about 2–3 MB (1080p, H.264, around 2 Mbps) for faster mobile loading.

## Logs and errors

- Server errors are logged as `[error] METHOD /path …`. Browser errors from customers' devices are logged as `[client-error] …`. Use the host's log viewer or alerts.
- Emails that couldn't be sent appear as `[mail]` or `[mail disabled]`.

## Moving to a dedicated database

The site currently shares the LMS database. Before taking orders and payments, give it its own:

1. Create a new MySQL 8 database (RDS in `ap-south-1`).
2. `npm run backup --prefix server` to export all `Divalora_*` data.
3. Point `server/.env` at the new database and run `npm run migrate --prefix server`.
4. Copy the data across with `mysqldump --tables Divalora_…` from the old database, or import the backup JSON (a restore script can be added when needed).

## Backups contain personal data

`backups/*.json` holds customer contacts and staff password hashes. Keep them private, never commit them (they're git-ignored), and store them encrypted.
