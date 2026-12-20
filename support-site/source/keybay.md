## First Setup

1. In **Online Store → Themes**, open the editor for Keybay. Work on a draft and keep a copy of the current theme.
2. In **Theme settings → Brand**, set the shop name or leave the field empty to use the Shopify store name. The second line is optional. Upload a logo to replace the built-in fish and lettering. Set a favicon and choose colors and fonts. Test button text against its background.
3. Turn **Animate bubbles and fins** on to bring the mascot to life. Visitors who prefer reduced motion see a still logo. Turn **Show the fish beside the store name** off to use text alone.
4. Set up products and collections in Shopify. Give each product accurate photos, alt text, pricing, descriptions and inventory. Make the products and collections available on the Online Store channel.

## Connect Your Catalog

In **Theme settings → Aquarium collections**, choose a collection for each destination. **Fish** and **Supplies** control the first slide buttons and footer links. Set **Freshwater Fish** and **Saltwater Fish** separately. The built-in menu labels shorten them to **Freshwater** and **Saltwater** under **Live Fish**.

- **Shop Fish** — All fish with the `fish` tag
- **Freshwater and Saltwater** — `fish` with the matching `freshwater` or `saltwater` tag
- **Shrimp & Snails** — `invertebrates`
- **Shop Supplies** — `supplies` on equipment, aquariums, food, care products, plants and ornaments
- **Tanks & Aquariums** — `tanks` on all aquariums and `kits` on complete kits
- **Tank sizes** — `under-10-gallons`, `10-19-gallons` or `20-gallons-up`
- **Food and water care** — `food` or `care`
- **Plants & Décor** — `plants` or `decor`
- **Filters & Equipment** — `equipment` plus `hang`, `sponge` or `canister` for each style

Selected collections take priority. Without a selection, Keybay looks for a matching collection handle, then uses a tagged parent collection where available or a product search. The canister link hides when an equipment collection has no canister tag or linked canister collection. Map empty destinations to populated collections or remove them with a custom menu.

In **Header**, leave **Use a custom menu** off to keep the aquarium navigation. Turn it on and select **Main menu** to use your own Shopify menu. Parents open dropdowns. Add a child link for each destination shoppers should be able to visit.

## Arrange the Homepage

- **Slideshow** supports up to five slides. Choose a scene or upload an image, describe it for screen readers and set each button link. Keep the main subject to the right on wide screens. Test how it crops on a phone. The second button on the planted scene opens the setup guide if its link is empty and guides are enabled.
- **Featured collections** supports up to nine circles. Each can have its own image, color, heading and collection. The group controls the fallback artwork and destination.
- **Featured products** shows 4, 8, 12 or 16 items. Choose a collection and arrange the items in Shopify. With no selection it uses the fish collection or the catalog.
- **Featured product** highlights one item. Choose **Add section → Featured product**, select the product, then arrange the title, price, tank details and buy buttons. You can also add a description, a compatible app block or Custom Liquid. The gallery uses images, video and 3D media from Shopify. Shoppers can buy a single-option item directly. Products with variants, gift cards and selling plans open the full product page for selection.
- **Family features** controls the care guides and quiz. Checklist progress and the best quiz score stay in the current browser. Clearing site data clears this progress. Visitors can shop without saving progress.
- Use **Footer** to choose a menu, newsletter signup, payment icons and Follow on Shop. Enter social profile links in **Social media**. Review your policies, newsletter consent and contact details before opening.

## Product Pages and Tank Details

In **Settings → Custom data → Products**, create these optional product metafields as single-line text. Enter only values verified for that species and product. Empty facts are hidden.

- **Water type** — `custom.keybay_habitat`
- **Minimum tank size** — `custom.keybay_gallons`
- **Adult size** — `custom.keybay_size`
- **Temperament** — `custom.keybay_temperament`
- **Care level** — `custom.keybay_requirements`

Open the product template to move **Tank details**, **Buy buttons**, **Pickup availability** and the description. Keep **Buy buttons** visible for purchasable items. Add images to variants in Shopify. Test the price, availability and media when you select each option. Related and complementary sections need recommendation data. Pickup requires a configured pickup location with eligible inventory.

When the cart includes products tagged `freshwater` and `saltwater`, it displays a reminder about separate habitats. This reminder does not determine species compatibility. Review all care copy with your aquatic specialist and adjust the theme language for your shop.

## Check Before Opening

Preview the storefront at phone and desktop sizes. Check every menu link and slide, search by product name, select a variant, switch gallery images, change the cart quantity and remove an item. Test shipping, inventory, discounts, taxes and checkout in a test environment. Confirm live-animal restrictions and fulfillment arrangements independently. Keep a rollback theme available. The theme does not import inventory, set shipping rates or activate payments.

## Frequently Asked Questions

**Why is a menu link showing no products?**

Open the collection in Shopify, confirm it contains available products and check its Online Store availability. Then choose it under **Aquarium collections**. If you use a custom menu, edit that menu’s link directly.

**Why does the featured product disappear in preview?**

The setup prompt appears only in the editor. Choose a product that is available to the Online Store and in the shopper’s market. Save the section and refresh your preview.

**Why aren’t tank details visible?**

Check that the product has values for the exact namespace and keys above. Confirm that **Tank details** is included in the product section. The theme hides blank values.

**How do I pause the bubbles or hide the quiz?**

Clear **Animate bubbles and fins** in **Brand**. To hide the quiz, open **Family features** and clear **Show the fish quiz**.

**Can I move a checklist to another device?**

Checklist progress is specific to the current browser. Switching devices or clearing site data starts a new checklist.

## Updates and Support

Duplicate the theme before making code changes or switching versions. Test your menus, app blocks, cart and checkout in the new copy before publishing. Keep the previous version in your theme library until you have checked the storefront.

For setup questions or a possible theme bug, [contact Broadway Pixels](https://support.broadwaypixels.com/contact?category=Themes&product=Keybay). Include your store URL, theme version, device and steps to reproduce the issue. Remove customer details, passwords and payment information from screenshots. For help with a third-party app’s own settings, contact its developer.
