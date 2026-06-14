const app = {
  contact: null,
  products: [],
  enquiries: [],
  activeQuick: "",
  editingImages: []
};

let revealObserver = null;

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

function formatPrice(product) {
  if (product.requestPrice || !product.price) return "Request Price";
  return `NGN ${Number(product.price).toLocaleString("en-NG")}`;
}

function whatsappUrl(message) {
  const phone = app.contact?.whatsapp || "2347036753758";
  return `https://wa.me/${phone}?text=${encodeURIComponent(message)}`;
}

function setWhatsAppLinks() {
  const message = "Hello DAMSY FITS, I would like to make an enquiry about your fashion wears.";
  $$(".whatsapp-link").forEach((link) => {
    link.href = whatsappUrl(message);
  });
}

function initRevealAnimations() {
  if (!("IntersectionObserver" in window)) {
    $$(".reveal").forEach((element) => element.classList.add("visible"));
    return;
  }
  revealObserver?.disconnect();
  revealObserver = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        entry.target.classList.add("visible");
        revealObserver.unobserve(entry.target);
      }
    });
  }, { threshold: 0.16 });
  $$(".reveal").forEach((element) => revealObserver.observe(element));
}

async function api(path, options = {}) {
  const response = await fetch(path, {
    headers: { "Content-Type": "application/json", ...(options.headers || {}) },
    credentials: "same-origin",
    ...options
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "Request failed.");
  return data;
}

function fileToDataUrl(file) {
  if (!file) return Promise.resolve("");
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

async function filesToDataUrls(fileList) {
  return Promise.all([...fileList].map(fileToDataUrl));
}

function getFormData(form) {
  const data = Object.fromEntries(new FormData(form).entries());
  $$("input[type=checkbox]", form).forEach((input) => {
    data[input.name] = input.checked;
  });
  return data;
}

function productCard(product) {
  const statusClass = product.stock === "Out of Stock" ? "Out of Stock" : product.stock;
  return `
    <article class="product-card">
      <a class="product-media" href="#product/${product.slug}" aria-label="View ${product.name}">
        <img src="${product.images?.[0] || "/assets/product-custom-photo.png"}" alt="${product.name}">
      </a>
      <div class="product-body">
        <div class="meta-row">
          <span class="pill">${product.audience}</span>
          <span class="pill">${product.category}</span>
        </div>
        <h3>${product.name}</h3>
        <strong class="price">${formatPrice(product)}</strong>
        <span class="stock">${statusClass}</span>
        <p>${product.description || ""}</p>
        <div class="chip-row">
          ${(product.sizes || []).slice(0, 4).map((item) => `<span class="pill">${item}</span>`).join("")}
        </div>
        <div class="button-row">
          <a class="cream-button" href="#product/${product.slug}">View Details</a>
          <a class="gold-button" href="#quote?product=${encodeURIComponent(product.name)}">Request Quote</a>
          <a class="whatsapp-button" href="${whatsappUrl(`Hello DAMSY FITS, I am interested in this product: ${product.name}. Please send me more details.`)}" target="_blank" rel="noreferrer">WhatsApp</a>
        </div>
      </div>
    </article>
  `;
}

function renderHome() {
  $("#featuredProducts").innerHTML = app.products
    .filter((product) => product.featured)
    .slice(0, 4)
    .map(productCard)
    .join("");

  const categories = ["Native wear", "Casual wear", "Corporate wear", "Dresses", "Shirts", "Trousers", "Two-piece outfits", "Accessories"];
  $("#categoryGrid").innerHTML = categories.map((category) => `
    <a href="#shop/${encodeURIComponent(category.toLowerCase())}">
      <strong>${category}</strong>
      <span>Browse stylish ${category.toLowerCase()} options.</span>
    </a>
  `).join("");
}

function populateFilters() {
  const categories = [...new Set(app.products.map((product) => product.category).filter(Boolean))].sort();
  $("#categoryFilter").innerHTML = `<option value="">All categories</option>${categories.map((category) => `<option>${category}</option>`).join("")}`;
  const quick = ["Latest arrivals", "Men", "Women", "Unisex", "Native wear", "Corporate wear", "Dresses", "Two-piece outfits", "Accessories"];
  $("#quickFilters").innerHTML = quick.map((item) => `<button type="button" data-filter="${item}">${item}</button>`).join("");
}

function productMatches(product) {
  const search = $("#searchInput").value.trim().toLowerCase();
  const category = $("#categoryFilter").value;
  const audience = $("#audienceFilter").value;
  const size = $("#sizeFilter").value.trim().toLowerCase();
  const color = $("#colorFilter").value.trim().toLowerCase();
  const stock = $("#stockFilter").value;
  const maxPrice = Number($("#priceFilter").value || 0);
  const text = [product.name, product.category, product.audience, product.description, product.fabric].join(" ").toLowerCase();

  if (search && !text.includes(search)) return false;
  if (category && product.category !== category) return false;
  if (audience && product.audience !== audience) return false;
  if (size && !(product.sizes || []).join(" ").toLowerCase().includes(size)) return false;
  if (color && !(product.colors || []).join(" ").toLowerCase().includes(color)) return false;
  if (stock && product.stock !== stock) return false;
  if (maxPrice && product.price && Number(product.price) > maxPrice) return false;

  if (app.activeQuick) {
    const quick = app.activeQuick.toLowerCase();
    if (quick === "latest arrivals" && !product.latest) return false;
    if (["men", "women", "unisex"].includes(quick) && product.audience.toLowerCase() !== quick) return false;
    if (!["latest arrivals", "men", "women", "unisex"].includes(quick) && product.category.toLowerCase() !== quick) return false;
  }

  return true;
}

function renderShop() {
  const products = app.products.filter(productMatches);
  $("#shopProducts").innerHTML = products.length
    ? products.map(productCard).join("")
    : `<div class="panel-form"><h2>No products found</h2><p>Try changing the filters or request a custom style quote.</p><a class="gold-button" href="#quote">Request Quote</a></div>`;
  $$("#quickFilters button").forEach((button) => {
    button.classList.toggle("active", button.dataset.filter === app.activeQuick);
  });
}

function renderProduct(slug) {
  const product = app.products.find((item) => item.slug === slug || item.id === slug);
  if (!product) {
    $("#product").innerHTML = `<div class="narrow-page"><h1>Product not found</h1><a class="gold-button" href="#shop">Back to shop</a></div>`;
    return;
  }
  const images = product.images?.length ? product.images : ["/assets/product-custom-photo.png"];
  $("#product").innerHTML = `
    <article class="product-detail">
      <div>
        <div class="gallery-main"><img id="galleryImage" src="${images[0]}" alt="${product.name}"></div>
        <div class="thumbs">${images.map((image) => `<button type="button" aria-label="Show image"><img src="${image}" alt=""></button>`).join("")}</div>
      </div>
      <div>
        <p class="eyebrow">${product.category}</p>
        <h1>${product.name}</h1>
        <strong class="price">${formatPrice(product)}</strong>
        <p>${product.description || ""}</p>
        <div class="detail-list">
          <div><strong>Audience</strong><br>${product.audience}</div>
          <div><strong>Availability</strong><br>${product.stock}</div>
          <div><strong>Sizes</strong><br>${(product.sizes || []).join(", ") || "Request size"}</div>
          <div><strong>Colours</strong><br>${(product.colors || []).join(", ") || "Request colour"}</div>
          <div><strong>Fabric</strong><br>${product.fabric || "Ask seller"}</div>
          <div><strong>Care</strong><br>${product.care || "Ask seller"}</div>
        </div>
        <div class="button-row">
          <a class="gold-button" href="#quote?product=${encodeURIComponent(product.name)}">Contact Seller About This Product</a>
          <a class="whatsapp-button" href="${whatsappUrl(`Hello DAMSY FITS, I am interested in this product: ${product.name}. Please send me more details.`)}" target="_blank" rel="noreferrer">Order via WhatsApp</a>
        </div>
      </div>
    </article>
  `;
  $$(".thumbs button").forEach((button) => {
    button.addEventListener("click", () => {
      $("#galleryImage").src = $("img", button).src;
    });
  });
}

function route() {
  const hash = location.hash || "#home";
  const [target, query] = hash.split("?");
  const routeName = target.replace("#", "").split("/")[0] || "home";
  $$(".page").forEach((page) => page.classList.remove("active"));

  if (routeName === "product") {
    $("#product").classList.add("active");
    renderProduct(decodeURIComponent(target.split("/")[1] || ""));
  } else if (routeName === "shop") {
    $("#shop").classList.add("active");
    const quick = decodeURIComponent(target.split("/")[1] || "").replace(/-/g, " ");
    if (quick) {
      const matched = ["latest", "latest arrivals"].includes(quick) ? "Latest arrivals" : titleCase(quick);
      app.activeQuick = matched;
    }
    renderShop();
  } else if ($("#" + routeName)) {
    $("#" + routeName).classList.add("active");
  } else {
    $("#home").classList.add("active");
  }

  if (routeName === "quote" && query) {
    const params = new URLSearchParams(query);
    $("#quoteProduct").value = params.get("product") || $("#quoteProduct").value;
  }

  if (routeName === "admin") checkAdmin();
  initRevealAnimations();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function titleCase(value) {
  return value.split(" ").filter(Boolean).map((word) => word.charAt(0).toUpperCase() + word.slice(1)).join(" ");
}

async function submitEnquiry(form, type, noteElement) {
  const data = getFormData(form);
  data.type = type;
  const fileInput = $("input[type=file]", form);
  if (fileInput?.files?.[0]) data.inspirationImage = await fileToDataUrl(fileInput.files[0]);
  const result = await api("/api/enquiries", { method: "POST", body: JSON.stringify(data) });
  noteElement.textContent = result.message;
  form.reset();
}

function bindStorefront() {
  $(".menu-toggle").addEventListener("click", () => {
    $(".main-nav").classList.toggle("open");
    $(".header-actions").classList.toggle("open");
  });

  $$(".main-nav a").forEach((link) => {
    link.addEventListener("click", () => {
      $(".main-nav").classList.remove("open");
      $(".header-actions").classList.remove("open");
    });
  });

  ["searchInput", "categoryFilter", "audienceFilter", "sizeFilter", "colorFilter", "stockFilter", "priceFilter"].forEach((id) => {
    $("#" + id).addEventListener("input", renderShop);
  });

  $("#clearFilters").addEventListener("click", () => {
    ["searchInput", "sizeFilter", "colorFilter", "priceFilter"].forEach((id) => $("#" + id).value = "");
    ["categoryFilter", "audienceFilter", "stockFilter"].forEach((id) => $("#" + id).value = "");
    app.activeQuick = "";
    renderShop();
  });

  $("#quickFilters").addEventListener("click", (event) => {
    const button = event.target.closest("button");
    if (!button) return;
    app.activeQuick = app.activeQuick === button.dataset.filter ? "" : button.dataset.filter;
    renderShop();
  });

  $("#quoteForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    const note = $("#quoteMessage");
    note.textContent = "Submitting request...";
    try {
      await submitEnquiry(event.currentTarget, "Quote Request", note);
    } catch (error) {
      note.textContent = error.message;
    }
  });

  $("#contactForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    const note = $("#contactMessage");
    note.textContent = "Sending message...";
    try {
      await submitEnquiry(event.currentTarget, "Contact Message", note);
    } catch (error) {
      note.textContent = error.message;
    }
  });

  window.addEventListener("hashchange", route);
}

async function checkAdmin() {
  try {
    await api("/api/admin/me");
    await loadAdmin();
  } catch {
    $("#adminLogin").classList.remove("hidden");
    $("#adminDashboard").classList.add("hidden");
    $("#logoutButton").classList.add("hidden");
  }
}

async function loadAdmin() {
  const [overview, enquiriesData, productsData] = await Promise.all([
    api("/api/admin/overview"),
    api("/api/admin/enquiries"),
    api("/api/products")
  ]);
  app.enquiries = enquiriesData.enquiries;
  app.products = productsData.products;
  $("#adminLogin").classList.add("hidden");
  $("#adminDashboard").classList.remove("hidden");
  $("#logoutButton").classList.remove("hidden");
  renderAdminOverview(overview);
  renderAdminProducts();
  renderAdminEnquiries();
  renderHome();
  populateFilters();
  renderShop();
}

function renderAdminOverview(data) {
  const labels = [
    ["Total products", data.totals.products],
    ["Total enquiries", data.totals.enquiries],
    ["New requests", data.totals.newRequests],
    ["Pending orders", data.totals.pending],
    ["Completed orders", data.totals.completed],
    ["Low-stock products", data.totals.lowStock]
  ];
  $("#dashboardCards").innerHTML = labels.map(([label, value]) => `<article><strong>${value}</strong><span>${label}</span></article>`).join("");
}

function renderAdminProducts() {
  $("#productsTable").innerHTML = `
    <thead><tr><th>Product</th><th>Category</th><th>Price</th><th>Stock</th><th>Flags</th><th>Actions</th></tr></thead>
    <tbody>
      ${app.products.map((product) => `
        <tr>
          <td><strong>${product.name}</strong><br>${product.audience}</td>
          <td>${product.category}</td>
          <td>${formatPrice(product)}</td>
          <td>${product.stock}</td>
          <td>${product.featured ? "Featured " : ""}${product.latest ? "Latest" : ""}</td>
          <td>
            <button class="cream-button" type="button" data-edit="${product.id}">Edit</button>
            <button class="ghost-button" type="button" data-delete="${product.id}">Delete</button>
          </td>
        </tr>
      `).join("")}
    </tbody>
  `;
}

function renderAdminEnquiries() {
  const statuses = ["New", "Contacted", "Quote Sent", "Pending Payment", "Processing", "Completed", "Cancelled"];
  $("#enquiriesTable").innerHTML = `
    <thead><tr><th>Customer</th><th>Product</th><th>Request</th><th>Date</th><th>Status</th></tr></thead>
    <tbody>
      ${app.enquiries.map((item) => `
        <tr>
          <td><strong>${item.name}</strong><br>${item.phone}<br>${item.email || ""}</td>
          <td>${item.productName || item.type}<br>${item.size || ""} ${item.color || ""}</td>
          <td>Qty: ${item.quantity || 1}<br>${item.deliveryLocation || ""}<br>${item.message || ""}</td>
          <td>${new Date(item.dateSubmitted).toLocaleString()}</td>
          <td>
            <select data-status="${item.id}">
              ${statuses.map((status) => `<option ${status === item.status ? "selected" : ""}>${status}</option>`).join("")}
            </select>
          </td>
        </tr>
      `).join("")}
    </tbody>
  `;
}

function fillProductForm(product) {
  const form = $("#productForm");
  form.id.value = product.id;
  form.name.value = product.name || "";
  form.category.value = product.category || "";
  form.audience.value = product.audience || "Unisex";
  form.price.value = product.price || "";
  form.stock.value = product.stock || "Available";
  form.sizes.value = (product.sizes || []).join(", ");
  form.colors.value = (product.colors || []).join(", ");
  form.fabric.value = product.fabric || "";
  form.description.value = product.description || "";
  form.care.value = product.care || "";
  form.requestPrice.checked = Boolean(product.requestPrice);
  form.featured.checked = Boolean(product.featured);
  form.latest.checked = Boolean(product.latest);
  app.editingImages = product.images || [];
  $("#productFormTitle").textContent = "Edit product";
  $("#productMessage").textContent = "Editing existing product. Upload new images only if you want to replace the current ones.";
}

function clearProductForm() {
  $("#productForm").reset();
  $("#productForm").id.value = "";
  app.editingImages = [];
  $("#productFormTitle").textContent = "Add product";
  $("#productMessage").textContent = "";
}

function bindAdmin() {
  $("#loginForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    const note = $("#loginMessage");
    note.textContent = "Signing in...";
    try {
      await api("/api/admin/login", { method: "POST", body: JSON.stringify(getFormData(event.currentTarget)) });
      note.textContent = "";
      await loadAdmin();
    } catch (error) {
      note.textContent = error.message;
    }
  });

  $("#logoutButton").addEventListener("click", async () => {
    await api("/api/admin/logout", { method: "POST", body: "{}" });
    $("#adminLogin").classList.remove("hidden");
    $("#adminDashboard").classList.add("hidden");
    $("#logoutButton").classList.add("hidden");
  });

  $("#resetForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    const data = getFormData(event.currentTarget);
    const note = $("#resetMessage");
    note.textContent = "Processing reset request...";
    try {
      if (data.token && data.password) {
        const result = await api("/api/admin/reset-password", { method: "POST", body: JSON.stringify(data) });
        note.textContent = result.message;
      } else {
        const result = await api("/api/admin/request-reset", { method: "POST", body: JSON.stringify({ email: data.email }) });
        note.textContent = result.message;
      }
    } catch (error) {
      note.textContent = error.message;
    }
  });

  $("#productForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const note = $("#productMessage");
    note.textContent = "Saving product...";
    try {
      const data = getFormData(form);
      const uploaded = await filesToDataUrls(form.images.files);
      data.images = uploaded.length ? uploaded : app.editingImages;
      const id = form.id.value;
      const result = await api(id ? `/api/admin/products/${id}` : "/api/admin/products", {
        method: id ? "PUT" : "POST",
        body: JSON.stringify(data)
      });
      note.textContent = `${result.product.name} saved.`;
      clearProductForm();
      await loadAdmin();
    } catch (error) {
      note.textContent = error.message;
    }
  });

  $("#cancelEdit").addEventListener("click", clearProductForm);

  $("#productsTable").addEventListener("click", async (event) => {
    const editId = event.target.dataset.edit;
    const deleteId = event.target.dataset.delete;
    if (editId) {
      const product = app.products.find((item) => item.id === editId);
      if (product) fillProductForm(product);
    }
    if (deleteId && confirm("Delete this product from DAMSY FITS?")) {
      await api(`/api/admin/products/${deleteId}`, { method: "DELETE" });
      await loadAdmin();
    }
  });

  $("#enquiriesTable").addEventListener("change", async (event) => {
    if (!event.target.dataset.status) return;
    await api(`/api/admin/enquiries/${event.target.dataset.status}`, {
      method: "PATCH",
      body: JSON.stringify({ status: event.target.value })
    });
    await loadAdmin();
  });
}

async function init() {
  $("#year").textContent = new Date().getFullYear();
  bindStorefront();
  bindAdmin();
  const data = await api("/api/site");
  app.contact = data.contact;
  app.products = data.products;
  setWhatsAppLinks();
  renderHome();
  populateFilters();
  renderShop();
  initRevealAnimations();
  route();
}

init().catch((error) => {
  document.body.insertAdjacentHTML("afterbegin", `<div class="panel-form" style="margin:16px">${error.message}</div>`);
});
