# yanikjay.com

A static site made of `index.html` and `styles.css`. It needs no build step.

## Before going live

Replace the placeholders. Each one is marked with an HTML comment in `index.html`.
- **Selected work:** the projects, years and descriptions.
- **Off hours:** your interests.
- **Contact:** your email, LinkedIn and GitHub links.

## Hosting with both domains (Netlify)

The plan is to serve the site at **yanikjay.com** and have **yanikjayaram.com** redirect to it.

1. Create a free account at netlify.com, then open **Add new site → Deploy manually**. Drag this `site` folder onto the page. You'll get a temporary address like `something.netlify.app`.
2. In the new site, open **Domain management → Add a domain** and enter `yanikjay.com`. Make it the primary domain.
3. Add `yanikjayaram.com` as a second domain on the same site. Netlify redirects any non-primary domain to the primary one automatically.
4. Point each domain at Netlify in Namecheap. Pick one of these options:
   - **Simplest:** use Netlify DNS. Netlify shows four nameservers. In Namecheap, open **Domain List → Manage → Nameservers → Custom DNS** and paste them in. Do this for both domains.
   - **Keep Namecheap DNS:** open **Manage → Advanced DNS** and add the records Netlify shows. Normally these are:
     - an `A` record for host `@` pointing to Netlify's load-balancer IP
     - a `CNAME` record for host `www` pointing to `something.netlify.app`

     Remove any parking-page records that are already there.
5. Wait for DNS to update. This usually takes minutes, but can take up to a few hours. Netlify then issues HTTPS certificates on its own.

To update the site later, drag the folder onto **Deploys** again.

Cloudflare Pages and GitHub Pages work too. The steps are the same: deploy the folder, add both domains, then point DNS at the host.
