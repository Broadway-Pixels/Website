## Install Brightline

1. In Shopify admin, open **Online Store → Themes**. Under **Draft themes**, open **Import** and choose **Upload zip file**.
   ![The Import menu in Shopify, with Upload zip file at the top.](/assets/theme-step-import.webp 182x116)
2. Choose the Brightline theme ZIP, then select **Upload file**. When the draft appears, choose **Edit theme**.
3. Open the draft’s **…** menu and select **Preview** to see it as a shopper. Your changes stay in the draft until you publish it.

## Add Your Logo

1. In the theme editor, open **Theme settings** using the gear in the sidebar.
   ![An arrow points to the Theme settings gear in the editor.](/assets/brightline-step-1-theme-settings.webp 300x194)
2. Expand **Logo and branding**.
   ![An arrow points to the Logo and branding setting.](/assets/brightline-step-2-logo-branding.webp 300x194)
3. Under **Logo**, choose your image. To replace one, select **Change**. Adjust **Logo width** and check the header in the mobile preview. Select **Save**.
   ![Arrows mark the Change control for the logo and the Logo width slider.](/assets/brightline-step-3-change-logo.webp 296x248)

The header displays your store name until you add a logo. If the artwork looks small at the desired width, crop the empty space around it before uploading. Set the browser tab icon under **Favicon image** in the same panel.

## Set Up the Home Page

1. Open **Home page** in the theme editor. Select the hero section, upload your image, and choose where its button leads.
2. Select **Featured collection** and choose the collection you want shoppers to browse. Open a product from the preview to check its price and options.
3. Open the header and footer sections and assign your menus. To change the links in a menu, edit it in **Content → Menus** in Shopify admin.
4. Under **Theme settings**, choose your colors, heading and body fonts, and cart style. Preview your hero image and menu on a phone before saving.

## Show Condition and Grade Badges

1. In Shopify admin, open **Settings → Metafields and metaobjects → Products**. Create single-line text definitions with the keys `custom.condition` and `custom.grade`.
2. Open a product and enter its condition and grade, such as **Refurbished** and **A**. Save the product.
3. Preview that product and its collection card. If you use tags instead, Brightline recognizes `condition:Refurbished`, `grade:A`, and `open-box`. A populated condition or grade metafield takes priority over its matching tag.

## Display Technical Specifications

1. Create the product metafields you want to display in the `specs` namespace. For a monitor, you might use `specs.screen_size` and `specs.resolution`. Enter the values on a product and save it.
2. In the theme editor, open **Products → Default product → Product information** and select the **Specifications** collapsible tab. If you removed it, add a **Collapsible tab** and set **Content source** to **Specs metafields (specs namespace)**.
3. Under **Spec metafield keys**, enter `screen_size:Screen size, resolution:Resolution` to set the row labels and order. Leave the list blank to display all populated specifications in that namespace. Preview a product with values and a product without them.

## Set Up Product Pages

Open **Products → Default product → Product information**. Arrange the variant picker, price, quantity and buy buttons. Add images, videos or 3D models to the product in Shopify admin, then check them in the gallery.

- **Variants.** Choose a picker style and preview two product options. Confirm that price, availability and the selected image match the variant you chose.
- **Pickup.** Configure pickup at a stocked location in Shopify. Enable **Show local pickup availability** under **Buy buttons** and preview a variant that location carries.
- **Gift cards.** Use a Shopify gift card product to offer delivery to a recipient. Check the recipient email and delivery date fields on the product page.

## Configure Collection Filters

1. Open **Shopify Search & Discovery → Filters** in Shopify admin. Add the sources shoppers need, such as availability or a product metafield for condition.
2. Save and open a collection containing products with different values. Apply a filter, change the sort order, then clear the filter.
3. Search for a product by name from your header and open the result. Brightline can also show matching pages and articles.

## Add Repair and Wholesale Pages

1. Under **Online Store → Pages**, create a page and enter its title and details.
2. Assign **repair** for repair inquiries or **wholesale** for trade inquiries. If the template is only in a draft theme, preview it in the theme editor first. Shopify’s page assignment menu uses the published theme’s templates.
3. Add the page to the relevant menu. Review the wording and send a test inquiry before sharing the page with customers.

## Accounts and Languages

Brightline includes sign-in, registration, order history and address templates for stores using legacy customer accounts. If you use Shopify’s newer customer accounts, edit those pages in the checkout and accounts editor.

Brightline’s default language is English. To change its wording, open the theme’s **…** menu and choose **Edit default theme content**. To offer more languages, publish translations in Shopify and enable the language selector in the footer.

## Update Your Theme

Duplicate the version you use today before installing an update. Review the new copy’s menus, logo, product settings and custom code. Preview a product, its collection and the cart before switching your storefront to the new version.

If you need help, include your store URL, your Brightline version and the step where you got stuck.
