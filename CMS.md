# TalkTrend CMS

The content manager lives at `/admin/`. The Overview shows your drafts, scheduled articles and recent activity, with links to every editor. All 471 imported articles, the pages, categories, tags, the author and the 535 images are already in it. You don't need to import anything.

## Setup

1. `DATABASE_URL` points at the site database. The CMS uses the same database.
2. Set `CMS_ADMIN_PASSWORD` (at least 12 characters) and `CMS_SESSION_SECRET` (at least 32 characters) as server environment variables: in `.env.local` for development, and in the hosting environment for production. Generate each value separately with `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`. You sign in with the password. Keep both values private. Changing the password signs everyone out.
3. Run `pnpm db:migrate` to add the CMS tables and columns. Existing content is not changed.
4. Start the site with `pnpm dev` and open `http://localhost:3000/admin/`.

If either variable is missing, the sign-in page says so and the CMS stays locked. After 5 wrong passwords, sign-in pauses for 15 minutes.

## Editing

- **Save draft** keeps your edits private. **Publish** updates the public site. On an article that is already live, a saved draft doesn't change the public page until you choose **Publish changes**. The badge shows *Published · unpublished changes* while you have a draft. **Ctrl+S** saves a draft.
- **Schedule**: set a future publish date in the Details tab and publish. The article appears on its own at that time. Times use the site's time zone.
- **Changing an address**: if you edit the URL of a published article or page, the old address redirects to the new one when you publish.
- **Preview** opens the latest saved version in the real site template. **Edit** opens the editor. **More → Delete** removes the article or page from the site after you confirm. To reuse a deleted article's address, create a new entry with the same URL. The address stays unavailable until you publish the new entry. **More → Unpublish** takes it off the site but keeps it as a draft. **More → Discard unpublished changes** throws a draft away.
- **Content tab**: the visual editor formats articles, pages and policies. The toolbar has paragraph and Heading 2, 3 and 4 (H2–H4, also as quick buttons), plus bold, italic, underline, strike, links, bulleted and numbered lists, quotes, tables, images, embeds (YouTube, Vimeo, Google Maps), a divider line, and undo/redo. **HTML** switches to the source code. The article title is the page's H1, so a pasted H1 becomes H2 (and H5/H6 become H4). The editor shows the text only; the public page adds its own decoration, such as the yellow bar above each H2. If an older article contains formatting the visual editor can't show, it opens in HTML view so nothing is lost.
- **Images**: upload in **Media**, or use the editor's **Image** button to pick or upload one. Edit the path and choose **Save path** to rename an image. Earlier paths keep working until you choose **Delete**, which removes the image and all its paths. The Media page shows where each image is used before you delete it.
- **FAQs**: paste each question on its own line with the answer underneath, and leave a blank line between pairs. The editor detects the entries and shows a preview, and warns you about a question without an answer. Published FAQs appear under the article and also generate FAQPage JSON-LD.
- **SEO tab**: SEO title, meta description (also shown under the headline), canonical URL and noindex, with a Google preview.
- **Schema tab**: paste JSON-LD. It is checked as you type, and a whole `<script>` tag is accepted too. Published schema is added to the page's own Article and Breadcrumb schema. If you add your own FAQPage, it replaces the one made from the FAQs tab.
- **Related stories**: choose up to three stories by searching their title or URL, or leave it on **Automatic** (newest stories from the same category).
- **History**: every save is kept. **Load into editor** brings back an older version; save or publish to keep it.
- **Tool pages**: the long content and FAQs of the Celebrity Age Calculator and Celebrity Net Worth Calculator are their pages under **Pages**. A paragraph that is only bold text right before a heading (for example **Definition**) shows as a small section label. The title, intro, trust notes and calculator labels are fixed in the site code.
- **Homepage**: choose up to four Editor's Picks for the cover and a Spotlight story. These go live when you save.
- **Header & footer**: controls the main menu and its dropdowns, the top bar links, footer columns, contact email, address, tagline and social links. Use **Save draft** to keep edits private, then **Publish navigation** to apply them site-wide.
- **Categories, Authors**: names, URLs, descriptions and SEO text for category pages, author photos, roles and bios. Tags are added in each article's Details tab.
- **Lists**: Articles, Pages and Media show the newest item first, so anything you add appears at the top. Imported WordPress articles follow by publish date.
