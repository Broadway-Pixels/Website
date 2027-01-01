const search = document.querySelector(".search-form");
if (search) {
  const query = search.querySelector("input");
  const resultArea = document.getElementById("results");
  const status = document.getElementById("result-status");
  const list = document.getElementById("result-list");
  const supportLink = document.getElementById("search-support");
  const stop = new Set("a an and are can do does for from how i in is it me my of on or the to what where with your".split(" "));
  const categorySuffix = new Set(["guide", "help", "support", "category", "directory"]);
  const categoryAlias = new Map([
    ["application", "app"], ["gaming", "game"], ["frequently asked question", "music"],
    ["frequent question", "music"], ["question", "music"], ["faq", "music"], ["music faq", "music"],
  ]);
  let indexPromise;
  let generation = 0;

  function singular(word) {
    if (word === "media" || word.length < 4 || /(?:ss|us|is|ics)$/.test(word)) return word;
    if (/[^aeiou]ies$/.test(word)) return word.slice(0, -3) + "y";
    if (/(?:ss|x|z|ch|sh)es$/.test(word)) return word.slice(0, -2);
    return word.endsWith("s") ? word.slice(0, -1) : word;
  }

  function words(text) {
    const tokens = String(text || "").toLowerCase().normalize("NFKD")
      .replace(/\p{M}/gu, "").replace(/\bcan['’]?t\b/gu, "cannot").match(/[\p{L}\p{N}]+/gu) || [];
    return tokens.map(singular);
  }

  function prepare(entry) {
    const field = value => new Set(words(value));
    return {
      entry, title: field(entry.title), product: field(entry.product), category: field(entry.category),
      topics: field((entry.topics || []).join(" ")), body: field(entry.text), context: field(entry.group),
      titlePhrase: words(entry.title).join(" "), productPhrase: words(entry.product).join(" "),
      categoryPhrase: words(entry.category).join(" "),
    };
  }

  function rank(entries, value) {
    const queryWords = words(value);
    const fullPhrase = queryWords.join(" ");
    const terms = [...new Set(queryWords.filter(term => !stop.has(term)))];
    if (!terms.length) return [];
    const phrase = terms.join(" ");
    const categoryKey = terms.filter(term => !categorySuffix.has(term)).join(" ");
    const directory = entries.find(row => row.entry.kind === "directory" &&
      row.categoryPhrase === (categoryAlias.get(categoryKey) || categoryKey));
    if (directory) {
      if (directory.categoryPhrase === "music") {
        const musicOnly = categoryKey === "music" || categoryKey === "music faq";
        return [directory, ...entries.filter(row => row.entry.kind === "answer" && (!musicOnly || row.categoryPhrase === "music"))];
      }
      // A category search should reveal the products a visitor can browse.
      const scoped = entries.filter(row => row.categoryPhrase === directory.categoryPhrase);
      const hubs = scoped.filter(row => row.entry.kind === "product");
      const hubNames = new Set(hubs.map(row => row.productPhrase));
      const guides = scoped.filter(row => row.entry.kind === "guide");
      return [directory, ...hubs, ...guides.filter(row => !hubNames.has(row.productPhrase)),
        ...guides.filter(row => hubNames.has(row.productPhrase)), ...scoped.filter(row =>
          row.entry.kind === "answer" || row.entry.url.startsWith(directory.entry.url + "#") && row.entry.kind === "heading")];
    }
    if (["contact", "contact us", "support", "get support", "request support", "contact support"].includes(phrase))
      return entries.filter(row => row.entry.kind === "support");
    const product = entries.filter(row => {
      if (!row.productPhrase) return false;
      const specific = terms.filter(term => !categorySuffix.has(term) && term !== row.categoryPhrase);
      return row.productPhrase === phrase || row.productPhrase === specific.join(" ");
    });
    if (product.length) {
      return [...product.filter(row => row.entry.kind === "product"), ...product.filter(row => row.entry.kind === "guide")];
    }
    const results = [];
    for (const row of entries) {
      let score = 0;
      let matches = true;
      for (const term of terms) {
        const weight = row.title.has(term) ? 14 : row.topics.has(term) ? 9 :
          row.product.has(term) ? 7 : row.category.has(term) ? 5 :
          row.context.has(term) ? 4 : row.body.has(term) ? 2 : 0;
        if (!weight) { matches = false; break; }
        score += weight;
      }
      if (!matches) continue;
      if (row.entry.kind === "support-guide" && row.entry.topics.some(topic => words(topic).join(" ") === phrase))
        score += 55;
      if (row.titlePhrase === fullPhrase || row.titlePhrase === phrase) score += 60;
      else if ((" " + row.titlePhrase + " ").includes(" " + phrase + " ")) score += 12;
      if (row.entry.kind === "heading" || row.entry.kind === "answer") score += 1;
      results.push({row, score});
    }
    return results.sort((a, b) => b.score - a.score).map(item => item.row);
  }

  function clear() {
    generation++;
    resultArea.hidden = true;
    list.replaceChildren();
    status.textContent = "";
  }

  async function show(value, focus) {
    const current = ++generation;
    if (!value.trim()) { clear(); return; }
    resultArea.hidden = false;
    supportLink.hidden = true;
    list.replaceChildren();
    status.textContent = "Searching…";
    try {
      indexPromise ??= fetch("/assets/search-index.json").then(response => {
        if (!response.ok) throw Error("index");
        return response.json();
      }).then(entries => entries.map(prepare));
      const entries = await indexPromise;
      if (current !== generation) return;
      const matches = rank(entries, value);
      for (const {entry} of matches) {
        const li = document.createElement("li");
        const link = document.createElement("a");
        const title = document.createElement("strong");
        const context = document.createElement("small");
        link.href = entry.url;
        title.textContent = entry.title;
        const label = entry.kind === "guide" && entry.category !== entry.group
          ? entry.category + " · " + entry.group : entry.group;
        context.textContent = label;
        link.append(title, context);
        li.append(link);
        list.append(li);
      }
      supportLink.hidden = matches.length > 0;
      status.textContent = matches.length
        ? `${matches.length} ${matches.length === 1 ? "result" : "results"} for “${value}”`
        : `No results for “${value}”. Try a product name.`;
      if (focus) {
        const heading = document.getElementById("results-heading");
        heading.tabIndex = -1;
        heading.focus();
        if (matchMedia("(max-width: 600px)").matches) resultArea.scrollIntoView({block: "start"});
      }
    } catch {
      indexPromise = undefined;
      if (current === generation) {
        status.textContent = "Search is unavailable. Browse the guides below.";
        supportLink.hidden = false;
      }
    }
  }

  function setURL(term) {
    const url = new URL(location.href);
    if (term) url.searchParams.set("q", term);
    else url.searchParams.delete("q");
    url.hash = "";
    if (url.href !== location.href) history.pushState(null, "", url);
  }
  search.addEventListener("submit", event => {
    event.preventDefault();
    const term = query.value.trim();
    setURL(term);
    show(term, true);
  });
  document.getElementById("clear-query").addEventListener("click", () => {
    query.value = "";
    setURL("");
    clear();
    query.focus();
  });
  function readURL() {
    query.value = new URL(location.href).searchParams.get("q") || "";
    show(query.value, false);
  }
  addEventListener("popstate", readURL);
  readURL();
}
document.querySelector("[data-print-guide]")?.addEventListener("click", () => window.print());
if (document.querySelector(".faq-list")) {
  function revealAnswer() {
    if (location.hash === "#label-inquiry") {
      location.replace("/contact?category=Music&topic=Inquiry");
      return;
    }
    const answer = document.getElementById(location.hash.slice(1));
    if (answer?.matches("details.faq-entry")) answer.open = true;
  }
  revealAnswer();
  window.addEventListener("pageshow", revealAnswer);
  window.addEventListener("hashchange", revealAnswer);
}
const toc = document.querySelector(".toc");
if (toc) {
  const large = matchMedia("(min-width:760px)");
  const sync = () => {
    toc.open = large.matches;
  };
  sync();
  large.addEventListener("change", sync);
}
const contactForm = document.getElementById("support-form");
if (contactForm) {
  const field = (id) => document.getElementById(id);
  const categories = JSON.parse(field("request-options").textContent);
  const category = field("request-category");
  const product = field("request-product");
  const reason = field("request-reason");
  const deletionProduct = field("deletion-game");
  const otherProduct = field("deletion-other-game");
  const guide = field("request-guide");
  const tip = field("contact-tip-copy");
  const generalTip = tip.textContent;
  const link = field("support-link");
  const linkLabel = field("link-label");
  const initialLinkLabel = linkLabel.cloneNode(true);
  const shot = field("theme-shot");
  let guidesPromise;
  let selection = 0;

  function updateDeletionProduct() {
    const other = deletionProduct.value === "other";
    field("deletion-other-game-field").hidden = !other;
    otherProduct.disabled = !other;
    otherProduct.required = other;
    const hints = {
      "Electric Buddy": "For a submitted charging report, describe the data you want removed.",
      "Fleeterbase": "You can also delete your account in the iPhone app under Account → Privacy.",
      "Steady": "You can also choose Delete account and data in the app’s Settings."
    };
    const note = field("deletion-product-note");
    note.textContent = hints[deletionProduct.value] || "";
    note.hidden = !note.textContent;
    if (note.hidden) deletionProduct.removeAttribute("aria-describedby");
    else deletionProduct.setAttribute("aria-describedby", note.id);
  }

  async function updateSuggestion() {
    const version = ++selection;
    guide.replaceChildren();
    guide.hidden = true;
    const selected = product.value && product.value !== "_other" ? product.value : category.value;
    if (!reason.value || (product.required && !product.value)) return;
    try {
      guidesPromise ??= fetch("/assets/product-guides.json").then(response => {
        if (!response.ok) throw Error("Support guides unavailable");
        return response.json();
      });
      const resources = await guidesPromise;
      if (version !== selection) return;
      const options = resources[selected];
      const resource = options && (Object.hasOwn(options, reason.value) ? options[reason.value] : options.default);
      if (resource) {
        const link = document.createElement("a");
        link.href = resource.url;
        link.textContent = resource.title;
        guide.append("Related guide · ", link);
        guide.hidden = false;
      }
    } catch {
      guidesPromise = undefined;
    }
  }

  function showCategory(name, initialProduct = "", initialReason = "") {
    const config = categories[name];
    const deleting = name === "Account Deletion";
    const hasProducts = Boolean(config?.products.length);
    const hasReasons = Boolean(config?.reasons.length);
    category.value = name;
    const theme = name === "Themes";
    link.required = theme;
    link.placeholder = theme ? "https://your-store.myshopify.com" : "https://";
    if (theme) linkLabel.textContent = "Store URL";
    else linkLabel.replaceChildren(...initialLinkLabel.cloneNode(true).childNodes);
    field("theme-shot-field").hidden = !theme;
    shot.disabled = !theme;
    if (!theme) shot.value = "";
    field("request-followup").hidden = !hasReasons;
    field("request-product-field").hidden = !hasProducts;
    product.disabled = !hasProducts;
    product.required = hasProducts;
    product.replaceChildren(new Option("Choose a product", ""));
    for (const item of config?.products || []) product.add(new Option(item, item));
    if (hasProducts) product.add(new Option("My product isn’t listed", "_other"));
    if (hasProducts) product.value = initialProduct;
    reason.disabled = !hasReasons;
    reason.required = hasReasons;
    reason.replaceChildren(new Option("Choose a topic", ""));
    for (const item of config?.reasons || []) reason.add(new Option(item, item));
    reason.value = initialReason;
    for (const [id, hide] of [["message-fields", deleting], ["deletion-fields", !deleting]]) {
      field(id).hidden = hide;
      field(id).disabled = hide;
    }
    if (deleting && initialProduct) deletionProduct.value = initialProduct === "_other" ? "other" : initialProduct;
    field("deletion-acknowledged").checked = false;
    updateDeletionProduct();
    tip.textContent = deleting ? "Use the email address associated with the account you want to delete."
      : theme ? "Include the theme version, device and steps to reproduce the problem."
      : name === "Music" ? "Include the artist or release name and a link to the track when relevant." : generalTip;
    updateSuggestion();
  }

  function restoreRoute() {
    const params = new URLSearchParams(location.search);
    const fromURL = (params.get("product") || "").toLowerCase();
    const requested = (params.get("category") || params.get("project") || "").toLowerCase();
    let name = Object.keys(categories).find(key => key.toLowerCase() === requested) || "";
    if (requested === "games") name = "Apps";
    let selected = "";
    for (const [key, config] of Object.entries(categories)) {
      const match = config.products.find(item => item.toLowerCase() === fromURL);
      if (match || key.toLowerCase() === fromURL) {
        name = key;
        selected = match || "";
        break;
      }
    }
    let topic = params.get("topic") || "";
    if (name === "Music" && topic.toLowerCase() === "label inquiry") topic = "Inquiry";
    if (location.hash === "#account-deletion" || requested === "account deletion" || topic === "Account Deletion") {
      showCategory("Account Deletion", selected);
    } else {
      showCategory(name, selected, categories[name]?.reasons.includes(topic) ? topic : "");
    }
  }

  function changeCategory(name, selected = "") {
    if (location.hash === "#account-deletion" && name !== "Account Deletion") {
      history.replaceState(null, "", location.pathname);
    }
    showCategory(name, selected);
  }
  category.addEventListener("change", () => changeCategory(category.value));
  product.addEventListener("change", updateSuggestion);
  reason.addEventListener("change", () => {
    if (reason.value === "Account Deletion") {
      changeCategory("Account Deletion", product.value);
      deletionProduct.focus();
    } else updateSuggestion();
  });
  deletionProduct.addEventListener("change", () => {
    field("deletion-acknowledged").checked = false;
    updateDeletionProduct();
  });
  contactForm.addEventListener("submit", event => event.preventDefault());
  window.addEventListener("hashchange", restoreRoute);
  restoreRoute();
}
