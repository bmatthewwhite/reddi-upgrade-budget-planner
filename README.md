# Reddi Upgrade Budget Planner

Home equipment replacement and budget planner for reddi.com.

| Branch    | Goes to                                          |
|-----------|--------------------------------------------------|
| `main`    | https://reddi.com/home-systems-calculator/        |
| `staging` | https://reddi.com/home-systems-calculator/staging/ |

Saving a change to either branch uploads the `planner/` folder to the server
automatically (GitHub Actions → FTP). Test on `staging`, then move it to `main`.

## Files (`planner/`)

| File                 | What it does |
|----------------------|--------------|
| `loader.js`          | The only file WordPress loads. Pulls in the newest CSS and JS on every deploy. |
| `calculator.js`      | The planner. Prices, lifespans, financing, options and text are in SETTINGS at the top. |
| `calculator.css`     | Styles. |
| `send-estimate.php`  | Emails "Schedule a Free Estimate" requests through WordPress (wp_mail) to brandonw@reddi.com and saves a backup CSV one level above public_html. Copies in `staging/` add "[TEST]" to the subject. |
| `index.html`         | Stand-alone test page (e.g. /home-systems-calculator/staging/index.html). |
| `.htaccess`          | Stops `loader.js` from being cached. |

## WordPress (one time)

Custom HTML block on the planner page:

```html
<div id="rlc-app"></div>
<script src="/home-systems-calculator/loader.js"></script>
```

After this, updates never need a WordPress edit. If you use a caching plugin,
clear its cache after big changes.

## One-time server setup

1. **FTP account:** `reddi` (the main cPanel account, home folder `/home/reddi`).
   Files upload to `public_html/home-systems-calculator/` and its `staging/` subfolder.
2. **GitHub → this repo → Settings → Secrets and variables → Actions**
   - *Secrets* tab → **New repository secret**, add:
     - `FTP_SERVER`: e.g. `ftp.reddi.com` or the server's IP
     - `FTP_USERNAME`: `reddi`
     - `FTP_PASSWORD`: its password
   - *Variables* tab (only if needed):
     - `FTP_PROTOCOL`: `ftps` (default) or `ftp` if FTPS fails
     - `FTP_PORT`: `21` (default)
     - `FTP_DIR_LIVE` / `FTP_DIR_STAGING`: defaults `public_html/home-systems-calculator/`
       and `public_html/home-systems-calculator/staging/`
3. **Actions tab → Deploy planner → Run workflow** (pick `main`, then `staging`).

## If a deploy fails

Open the **Actions** tab and click the failed run.

- *Login authentication failed*: check `FTP_USERNAME` (full login with @domain) and `FTP_PASSWORD`.
- *Timeout / connection refused*: the server may block outside FTP. In WHM, check
  cPHulk / firewall (CSF) and allow FTP; or set `FTP_PROTOCOL` to `ftp`.
- *Certificate errors with FTPS*: set `FTP_SERVER` to the server's hostname
  that matches its SSL certificate, or set `FTP_PROTOCOL` to `ftp`.
