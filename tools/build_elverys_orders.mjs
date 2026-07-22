import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { SpreadsheetFile, Workbook } from "@oai/artifact-tool";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const csvPath = path.join(rootDir, "elverys_simulated_orders.csv");
const xlsxPath = path.join(rootDir, "elverys_simulated_orders.xlsx");
const productSourceUrl = "https://www.elverys.ie/products.json?limit=250";

const orderHeaders = [
  "order_id",
  "customer_id",
  "customer_name",
  "email",
  "phone_last4",
  "postcode",
  "county",
  "order_date",
  "channel",
  "order_status",
  "payment_status",
  "fulfilment_type",
  "delivery_method",
  "store",
  "courier",
  "tracking_number",
  "estimated_delivery_date",
  "delivered_date",
  "return_status",
  "refund_status",
  "refund_amount",
  "item_count",
  "sku_list",
  "product_names",
  "categories",
  "brands",
  "subtotal",
  "discount_code",
  "discount_amount",
  "delivery_fee",
  "total",
  "currency",
  "payment_method",
  "order_notes",
  "source_product_urls"
];

const dictionaryRows = [
  ["Field", "Description"],
  ["order_id", "Simulated customer-facing order reference customers can ask the chatbot about."],
  ["customer_id", "Simulated customer account ID."],
  ["customer_name", "Synthetic customer name."],
  ["email", "Synthetic customer email for order verification scenarios."],
  ["phone_last4", "Synthetic last four digits of phone number."],
  ["postcode", "Synthetic Irish routing key/Eircode-style value."],
  ["county", "Delivery county."],
  ["order_date", "Date the simulated order was placed."],
  ["channel", "Online, app, mobile web, or store-assisted online order."],
  ["order_status", "Customer-facing order state such as Delivered, Shipped, Processing, Ready for Collection, Returned, or Cancelled."],
  ["payment_status", "Payment state such as Paid, Authorised, Refunded, Partially Refunded, or Voided."],
  ["fulfilment_type", "Home Delivery or Click & Collect."],
  ["delivery_method", "Standard, Next Day, Oversized/Home Gym, Click & Collect, or E-Gift Card delivery."],
  ["store", "Collection or fulfilment store where relevant."],
  ["courier", "Courier or fulfilment method."],
  ["tracking_number", "Simulated tracking reference."],
  ["estimated_delivery_date", "Expected delivery or collection date for open orders."],
  ["delivered_date", "Actual delivered/collected date for completed orders."],
  ["return_status", "Return state such as Not Requested, Requested, In Transit, Received, Completed, or Not Eligible."],
  ["refund_status", "Refund state such as None, Pending, Refunded, Partially Refunded, or Cancelled."],
  ["refund_amount", "Refunded amount for returned/cancelled orders."],
  ["item_count", "Number of line items in the order."],
  ["sku_list", "Pipe-separated simulated SKUs."],
  ["product_names", "Pipe-separated product names based on current Elverys product data."],
  ["categories", "Pipe-separated product types from Elverys product data."],
  ["brands", "Pipe-separated vendors/brands from Elverys product data."],
  ["subtotal", "Pre-discount and pre-delivery order value."],
  ["discount_code", "Promotion code or NONE."],
  ["discount_amount", "Discount value."],
  ["delivery_fee", "Delivery charge."],
  ["total", "Order total after discount and delivery fee."],
  ["currency", "EUR."],
  ["payment_method", "Simulated payment method."],
  ["order_notes", "Short operational note useful for chatbot responses."],
  ["source_product_urls", "Pipe-separated Elverys product URLs used for the simulated order items."]
];

const firstNames = [
  "Aoife",
  "Conor",
  "Ciara",
  "Liam",
  "Niamh",
  "Sean",
  "Emma",
  "Cian",
  "Sophie",
  "Darragh",
  "Roisin",
  "Eoin",
  "Grace",
  "Oisin",
  "Sarah",
  "Daniel",
  "Aisling",
  "Adam",
  "Megan",
  "Patrick"
];
const lastNames = [
  "Murphy",
  "Kelly",
  "Byrne",
  "Walsh",
  "Ryan",
  "O'Brien",
  "O'Connor",
  "Doyle",
  "McCarthy",
  "Gallagher",
  "Dunne",
  "Kennedy",
  "Lynch",
  "Murray",
  "Quinn"
];
const counties = [
  "Dublin",
  "Cork",
  "Galway",
  "Mayo",
  "Limerick",
  "Waterford",
  "Kerry",
  "Kildare",
  "Meath",
  "Sligo",
  "Donegal",
  "Tipperary"
];
const stores = [
  "Dublin - Henry Street",
  "Dublin - Blanchardstown",
  "Cork - Mahon Point",
  "Galway - Headford Road",
  "Limerick - Crescent",
  "Mayo - Castlebar",
  "Waterford",
  "Sligo",
  "Kildare Village",
  "Online Warehouse"
];
const paymentMethods = ["Visa", "Mastercard", "PayPal", "Klarna", "Humm", "One4All", "Gift Card"];
const channels = ["Website", "Mobile Web", "App", "Store-Assisted Online"];
const discountCodes = ["NONE", "NONE", "NONE", "EXTRA15", "STUDENT10", "BOGOHALF", "FREESHIP70", "SUMMER20"];

function randomFactory(seed) {
  let value = seed >>> 0;
  return () => {
    value = (value * 1664525 + 1013904223) >>> 0;
    return value / 2 ** 32;
  };
}

const random = randomFactory(20260722);

function pick(items) {
  return items[Math.floor(random() * items.length)];
}

function money(value) {
  return Math.round(value * 100) / 100;
}

function csvEscape(value) {
  const text = value == null ? "" : String(value);
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function toCsv(rows) {
  return rows.map((row) => row.map(csvEscape).join(",")).join("\n");
}

function addDays(date, days) {
  const copy = new Date(date);
  copy.setDate(copy.getDate() + days);
  return copy;
}

function isoDate(date) {
  return date.toISOString().slice(0, 10);
}

function weightedStatus() {
  const statusMix = [
    ["Delivered", 0.38],
    ["Complete", 0.14],
    ["Shipped", 0.11],
    ["Out for Delivery", 0.06],
    ["Processing", 0.08],
    ["Awaiting Dispatch", 0.05],
    ["Ready for Collection", 0.05],
    ["Collected", 0.04],
    ["Return Requested", 0.03],
    ["Returned", 0.03],
    ["Refunded", 0.02],
    ["Cancelled", 0.01]
  ];
  const threshold = random();
  let running = 0;
  for (const [status, weight] of statusMix) {
    running += weight;
    if (threshold <= running) return status;
  }
  return "Delivered";
}

function inferPrice(product) {
  const variantPrices = (product.variants || [])
    .map((variant) => Number(variant.price))
    .filter((price) => Number.isFinite(price) && price > 0);
  if (variantPrices.length) return pick(variantPrices);

  const type = (product.product_type || "").toLowerCase();
  if (type.includes("trampoline") || type.includes("treadmill")) return 399 + random() * 600;
  if (type.includes("shoe") || type.includes("trainer") || type.includes("boot")) return 45 + random() * 130;
  if (type.includes("jacket")) return 35 + random() * 100;
  if (type.includes("ball")) return 12 + random() * 70;
  return 10 + random() * 90;
}

async function fetchProducts() {
  const response = await fetch(productSourceUrl);
  if (!response.ok) throw new Error(`Product fetch failed: ${response.status}`);
  const data = await response.json();
  return data.products
    .filter((product) => product.title && product.handle)
    .slice(0, 120)
    .map((product) => ({
      title: product.title,
      brand: product.vendor || "Intersport Elverys",
      category: product.product_type || "Sports Product",
      handle: product.handle,
      price: inferPrice(product),
      sku:
        product.variants?.find((variant) => variant.sku)?.sku ||
        `ELV-${String(product.id || product.handle.length).slice(-6)}`
    }));
}

function makeOrder(index, products) {
  const orderId = `ELV-${String(740000 + index).padStart(6, "0")}`;
  const firstName = pick(firstNames);
  const lastName = pick(lastNames);
  const county = pick(counties);
  const status = weightedStatus();
  const orderDate = addDays(new Date("2026-04-01T10:00:00Z"), Math.floor(random() * 112));
  const itemCount = 1 + Math.floor(random() * 4);
  const items = Array.from({ length: itemCount }, () => pick(products));
  const fulfilmentType = random() < 0.23 ? "Click & Collect" : "Home Delivery";
  const oversized = items.some((item) => /trampoline|treadmill|bike|home gym|basketball/i.test(item.category + item.title));
  const giftCard = items.some((item) => /gift card/i.test(item.title));
  const deliveryMethod =
    fulfilmentType === "Click & Collect"
      ? "Click & Collect"
      : giftCard
        ? "E-Gift Card Email"
        : oversized
          ? "Oversized/Home Gym Delivery"
          : random() < 0.16
            ? "Next Day Delivery"
            : "Standard Delivery";
  const deliveryFee =
    deliveryMethod === "Click & Collect" || deliveryMethod === "E-Gift Card Email"
      ? 0
      : deliveryMethod === "Next Day Delivery"
        ? 6.99
        : deliveryMethod === "Oversized/Home Gym Delivery"
          ? pick([20, 40])
          : 5.99;
  const subtotal = money(items.reduce((sum, item) => sum + item.price, 0));
  const discountCode = pick(discountCodes);
  const discountAmount =
    discountCode === "NONE"
      ? 0
      : money(subtotal * (discountCode === "SUMMER20" ? 0.2 : discountCode === "EXTRA15" ? 0.15 : 0.1));
  const total = money(Math.max(0, subtotal - discountAmount + (subtotal >= 70 && deliveryMethod === "Standard Delivery" ? 0 : deliveryFee)));
  const estimatedDeliveryDate = addDays(orderDate, deliveryMethod === "Next Day Delivery" ? 1 : oversized ? 11 : fulfilmentType === "Click & Collect" ? 2 : 4);
  const deliveredDate = ["Delivered", "Complete", "Collected", "Returned", "Refunded"].includes(status)
    ? addDays(orderDate, deliveryMethod === "Next Day Delivery" ? 1 : oversized ? 10 : fulfilmentType === "Click & Collect" ? 2 : 3)
    : null;
  const paymentStatus =
    status === "Cancelled"
      ? "Voided"
      : status === "Refunded"
        ? "Refunded"
        : status === "Returned"
          ? "Partially Refunded"
          : "Paid";
  const returnStatus =
    status === "Return Requested"
      ? "Requested"
      : status === "Returned"
        ? "Received"
        : status === "Refunded"
          ? "Completed"
          : status === "Cancelled"
            ? "Not Eligible"
            : "Not Requested";
  const refundStatus =
    status === "Refunded"
      ? "Refunded"
      : status === "Returned"
        ? "Pending"
        : status === "Cancelled"
          ? "Cancelled"
          : "None";
  const refundAmount =
    refundStatus === "Refunded" ? total : refundStatus === "Pending" ? money(total * 0.5) : 0;
  const courier =
    fulfilmentType === "Click & Collect"
      ? "Elverys Store"
      : deliveryMethod === "Oversized/Home Gym Delivery"
        ? "Elverys Home Gym Team"
        : giftCard
          ? "Email"
          : pick(["An Post", "DPD Ireland"]);
  const trackingNumber =
    courier === "Email"
      ? `EGIFT-${String(900000 + index)}`
      : courier === "Elverys Store"
        ? `CNC-${String(800000 + index)}`
        : `${courier.startsWith("DPD") ? "DPD" : "ANP"}${String(100000000 + index * 37).slice(-9)}`;
  const noteByStatus = {
    Delivered: "Delivered successfully. Customer can use the tracking link for delivery proof.",
    Complete: "Order complete and closed.",
    Shipped: "Dispatched from warehouse and on the way.",
    "Out for Delivery": "Courier scan shows out for delivery today.",
    Processing: "Payment captured and order is being prepared.",
    "Awaiting Dispatch": "Items allocated and waiting for dispatch scan.",
    "Ready for Collection": "Ready for collection email sent to customer.",
    Collected: "Click & Collect order collected in store.",
    "Return Requested": "Customer started a return request.",
    Returned: "Return received and refund is being checked.",
    Refunded: "Refund completed to original payment method.",
    Cancelled: "Order cancelled before dispatch."
  };

  return [
    orderId,
    `CUST-${String(31000 + Math.floor(random() * 9000))}`,
    `${firstName} ${lastName}`,
    `${firstName}.${lastName}${index}@example.com`.toLowerCase().replace(/'/g, ""),
    String(1000 + Math.floor(random() * 9000)),
    `${pick(["D01", "D02", "T12", "H91", "V94", "F23", "P31"])} ${String(Math.floor(random() * 9000)).padStart(4, "0")}`,
    county,
    isoDate(orderDate),
    pick(channels),
    status,
    paymentStatus,
    fulfilmentType,
    deliveryMethod,
    fulfilmentType === "Click & Collect" ? pick(stores.filter((store) => store !== "Online Warehouse")) : "Online Warehouse",
    courier,
    trackingNumber,
    isoDate(estimatedDeliveryDate),
    deliveredDate ? isoDate(deliveredDate) : "",
    returnStatus,
    refundStatus,
    refundAmount,
    itemCount,
    items.map((item, itemIndex) => `${item.sku}-${itemIndex + 1}`).join(" | "),
    items.map((item) => item.title).join(" | "),
    [...new Set(items.map((item) => item.category))].join(" | "),
    [...new Set(items.map((item) => item.brand))].join(" | "),
    subtotal,
    discountCode,
    discountAmount,
    subtotal >= 70 && deliveryMethod === "Standard Delivery" ? 0 : deliveryFee,
    total,
    "EUR",
    pick(paymentMethods),
    noteByStatus[status],
    items.map((item) => `https://www.elverys.ie/products/${item.handle}`).join(" | ")
  ];
}

function columnLetter(index) {
  let result = "";
  let number = index + 1;
  while (number > 0) {
    const remainder = (number - 1) % 26;
    result = String.fromCharCode(65 + remainder) + result;
    number = Math.floor((number - 1) / 26);
  }
  return result;
}

async function buildWorkbook(rows) {
  const workbook = Workbook.create();
  const transactions = workbook.worksheets.add("Transactions");
  const dictionary = workbook.worksheets.add("Data Dictionary");
  const summary = workbook.worksheets.add("Summary");

  transactions.getRangeByIndexes(0, 0, rows.length, orderHeaders.length).values = rows;
  transactions.freezePanes.freezeRows(1);
  transactions.getRange("A1:AI1").format = {
    fill: "#007A53",
    font: { bold: true, color: "#FFFFFF" }
  };
  transactions.getRange("A1:AI1001").format.borders = {
    preset: "inside",
    style: "thin",
    color: "#D9E2E8"
  };
  transactions.getRange("H2:H1001").setNumberFormat("yyyy-mm-dd");
  transactions.getRange("Q2:R1001").setNumberFormat("yyyy-mm-dd");
  transactions.getRange("U2:U1001").setNumberFormat("€#,##0.00");
  transactions.getRange("AA2:AE1001").setNumberFormat("€#,##0.00");
  transactions.getRange("A:AI").format.autofitColumns();
  transactions.tables.add("A1:AI1001", true, "OrdersTable");

  dictionary.getRangeByIndexes(0, 0, dictionaryRows.length, 2).values = dictionaryRows;
  dictionary.getRange("A1:B1").format = {
    fill: "#174B8F",
    font: { bold: true, color: "#FFFFFF" }
  };
  dictionary.getRange("A:B").format.autofitColumns();
  dictionary.getRange("B:B").format.wrapText = true;
  dictionary.tables.add(`A1:B${dictionaryRows.length}`, true, "DictionaryTable");

  summary.getRange("A1:D1").values = [["Metric", "Formula", "Value", "Notes"]];
  summary.getRange("A2:B7").values = [
    ["Total Orders", "'=COUNTA(Transactions!A2:A1001)"],
    ["Delivered or Complete", "'=COUNTIF(Transactions!J2:J1001,\"Delivered\") + COUNTIF(...,\"Complete\") + COUNTIF(...,\"Collected\")"],
    ["Open Orders", "'=COUNTIF shipped/out for delivery/processing/awaiting dispatch/ready for collection"],
    ["Return/Refund Cases", "'=COUNTIF return requested/returned/refunded"],
    ["Cancelled Orders", "'=COUNTIF(Transactions!J2:J1001,\"Cancelled\")"],
    ["Gross Order Value", "'=SUM(Transactions!AE2:AE1001)"]
  ];
  summary.getRange("C2:C7").formulas = [
    ["=COUNTA(Transactions!A2:A1001)"],
    ["=COUNTIF(Transactions!J2:J1001,\"Delivered\")+COUNTIF(Transactions!J2:J1001,\"Complete\")+COUNTIF(Transactions!J2:J1001,\"Collected\")"],
    ["=COUNTIF(Transactions!J2:J1001,\"Shipped\")+COUNTIF(Transactions!J2:J1001,\"Out for Delivery\")+COUNTIF(Transactions!J2:J1001,\"Processing\")+COUNTIF(Transactions!J2:J1001,\"Awaiting Dispatch\")+COUNTIF(Transactions!J2:J1001,\"Ready for Collection\")"],
    ["=COUNTIF(Transactions!J2:J1001,\"Return Requested\")+COUNTIF(Transactions!J2:J1001,\"Returned\")+COUNTIF(Transactions!J2:J1001,\"Refunded\")"],
    ["=COUNTIF(Transactions!J2:J1001,\"Cancelled\")"],
    ["=SUM(Transactions!AE2:AE1001)"]
  ];
  summary.getRange("D2:D7").values = [
    ["All simulated transactions"],
    ["Orders customers may ask proof/status questions about"],
    ["Orders still active"],
    ["Orders with aftersales state"],
    ["Cancelled before dispatch"],
    ["Total simulated order value"]
  ];
  summary.getRange("A1:D1").format = {
    fill: "#19212A",
    font: { bold: true, color: "#FFFFFF" }
  };
  summary.getRange("C7").setNumberFormat("€#,##0.00");
  summary.getRange("A:D").format.autofitColumns();
  summary.tables.add("A1:D7", true, "SummaryTable");

  const errors = await workbook.inspect({
    kind: "match",
    searchTerm: "#REF!|#DIV/0!|#VALUE!|#NAME\\?|#N/A",
    options: { useRegex: true, maxResults: 50 },
    summary: "formula error scan"
  });
  console.log(errors.ndjson);

  const preview = await workbook.render({
    sheetName: "Summary",
    autoCrop: "all",
    scale: 1,
    format: "png"
  });
  await fs.writeFile(path.join(rootDir, "elverys_simulated_orders_preview.png"), new Uint8Array(await preview.arrayBuffer()));

  const output = await SpreadsheetFile.exportXlsx(workbook);
  await output.save(xlsxPath);
}

const products = await fetchProducts();
const rows = [orderHeaders];
for (let index = 1; index <= 1000; index += 1) {
  rows.push(makeOrder(index, products));
}

await fs.writeFile(csvPath, `${toCsv(rows)}\n`, "utf8");
await buildWorkbook(rows);

console.log(`Wrote ${rows.length - 1} orders to ${csvPath}`);
console.log(`Wrote workbook to ${xlsxPath}`);
