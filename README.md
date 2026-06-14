# DAMSY FITS Website

A responsive fashion storefront and admin dashboard for DAMSY FITS.

## Run locally

```powershell
node server.js
```

Open `http://localhost:8090`.

## Admin login

- URL: `http://localhost:8090/#admin`
- Username: set with `ADMIN_USERNAME`, or `admin` if not configured

Set private admin credentials before production:

```powershell
$env:ADMIN_USERNAME="admin"
$env:ADMIN_PASSWORD="use-a-strong-private-password"
node server.js
```

When `ADMIN_USERNAME` or `ADMIN_PASSWORD` is set, the saved admin login is updated automatically. If the data file is ever recreated without `ADMIN_PASSWORD`, a one-time setup password is written locally inside the `data` folder.

To enable password reset, set `ADMIN_RESET_TOKEN` and use the reset form on the admin page.

## Data

Products, enquiries, admin password hash, and reset requests are stored in `data/db.json`.

## Contact details

- Phone/WhatsApp: `07036753758`
- Email: `esthereseola22@gmail.com`
- Address: `By OUI, Ipetumodu, Osun State`
