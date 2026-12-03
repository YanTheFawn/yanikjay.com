# yanikjay.com

A static site made of `index.html` and `styles.css`. It needs no build step.

## Hosting

The site is served by GitHub Pages from the `main` branch of this repository. The `CNAME` file sets the custom domain to **yanikjay.com**. Pushing to `main` publishes changes within a minute or two.

## DNS (Namecheap)

**yanikjay.com** (Domain List → Manage → Advanced DNS). Remove any parking records, then add:

| Type | Host | Value |
|---|---|---|
| A | @ | 185.199.108.153 |
| A | @ | 185.199.109.153 |
| A | @ | 185.199.110.153 |
| A | @ | 185.199.111.153 |
| CNAME | www | yanthefawn.github.io. |

**yanikjayaram.com** redirects to the main domain. In Advanced DNS, remove any parking records, then add:

| Type | Host | Value |
|---|---|---|
| URL Redirect (Permanent 301) | @ | https://yanikjay.com |
| URL Redirect (Permanent 301) | www | https://yanikjay.com |

Once DNS has updated, turn on **Enforce HTTPS** in the repository's Settings → Pages.

## Before going live

Replace the placeholders marked with HTML comments in `index.html`: the contact email, LinkedIn and GitHub links, and the two "Coming soon" products.
