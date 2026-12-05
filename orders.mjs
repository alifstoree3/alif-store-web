import { getStore } from "@netlify/blobs";

const STORE_NAME = "alif-store-orders";
const ORDERS_KEY = "orders-list";
const MAX_ORDERS = 500;
const ALLOWED_STATUSES = [
  "Menunggu konfirmasi admin",
  "Sedang diproses",
  "Selesai",
  "Dibatalkan",
];

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}

function cleanText(value, maxLen = 200) {
  return String(value ?? "").trim().slice(0, maxLen);
}

function isAdminAuthorized(req) {
  // Atur ADMIN_PIN di Netlify Environment Variables sebelum digunakan.
  const expectedPin = process.env.ADMIN_PIN;
  const providedPin = req.headers.get("x-admin-pin") || "";
  return Boolean(expectedPin) && providedPin.length > 0 && providedPin === expectedPin;
}

async function readOrders(store) {
  const data = await store.get(ORDERS_KEY, { type: "json" });
  return Array.isArray(data) ? data : [];
}

async function writeOrders(store, orders) {
  await store.setJSON(ORDERS_KEY, orders.slice(0, MAX_ORDERS));
}

export default async function handler(req) {
  const store = getStore(STORE_NAME);
  const url = new URL(req.url);

  try {
    if (req.method === "GET") {
      const idsParam = url.searchParams.get("ids");
      const orders = await readOrders(store);

      if (idsParam !== null) {
        const requestedIds = new Set(
          idsParam
            .split(",")
            .map((id) => cleanText(id, 40))
            .filter(Boolean)
        );
        const matched = orders.filter((item) => requestedIds.has(item.id));
        return json({ orders: matched });
      }

      if (!isAdminAuthorized(req)) {
        return json({ error: "PIN admin tidak valid." }, 401);
      }

      return json({ orders });
    }

    if (req.method === "POST") {
      const body = await req.json();
      const jenis = cleanText(body.jenis, 60);
      const produk = cleanText(body.produk, 150);
      const metode = cleanText(body.metode, 60);
      const harga = Number(body.harga);

      if (!jenis || !produk || !metode || !Number.isFinite(harga) || harga < 0) {
        return json({ error: "Data pesanan tidak lengkap atau tidak valid." }, 400);
      }

      const orders = await readOrders(store);
      const id =
        cleanText(body.id, 40) ||
        "AS-" + Date.now().toString(36).toUpperCase();

      if (orders.some((item) => item.id === id)) {
        return json({ error: "ID pesanan sudah terdaftar." }, 409);
      }

      const newOrder = {
        id,
        tanggal: new Date().toISOString(),
        status: "Menunggu konfirmasi admin",
        jenis,
        produk,
        harga,
        metode,
        nama: cleanText(body.nama, 80),
        username: cleanText(body.username, 80),
      };

      orders.unshift(newOrder);
      await writeOrders(store, orders);
      return json({ order: newOrder }, 201);
    }

    if (req.method === "PATCH") {
      if (!isAdminAuthorized(req)) {
        return json({ error: "PIN admin tidak valid." }, 401);
      }

      const body = await req.json();
      const id = cleanText(body.id, 40);
      const status = cleanText(body.status, 60);

      if (!id || !ALLOWED_STATUSES.includes(status)) {
        return json({ error: "ID atau status pesanan tidak valid." }, 400);
      }

      const orders = await readOrders(store);
      const index = orders.findIndex((item) => item.id === id);
      if (index === -1) {
        return json({ error: "Pesanan tidak ditemukan." }, 404);
      }

      orders[index] = {
        ...orders[index],
        status,
        updatedAt: new Date().toISOString(),
      };
      await writeOrders(store, orders);
      return json({ order: orders[index] });
    }

    if (req.method === "DELETE") {
      if (!isAdminAuthorized(req)) {
        return json({ error: "PIN admin tidak valid." }, 401);
      }

      const id = cleanText(url.searchParams.get("id"), 40);
      if (!id) {
        return json({ error: "Parameter id wajib diisi." }, 400);
      }

      const orders = await readOrders(store);
      const filtered = orders.filter((item) => item.id !== id);
      if (filtered.length === orders.length) {
        return json({ error: "Pesanan tidak ditemukan." }, 404);
      }

      await writeOrders(store, filtered);
      return json({ deleted: id });
    }

    return json({ error: "Method tidak didukung." }, 405);
  } catch (err) {
    console.error("Orders function error:", err);
    return json(
      { error: "Terjadi kesalahan pada server database." },
      500
    );
  }
}
