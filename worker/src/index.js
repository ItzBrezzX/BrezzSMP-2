import { verifyKey } from "discord-interactions";

const API = "https://discord.com/api/v10";
const NAME_RE = /^[A-Za-z0-9_]{3,16}$/;
const CATEGORIES = new Set([
  "killaura", "fly", "xray", "reach", "autoclick", "exploit",
  "grief", "scam", "toxic", "ads", "alt", "other",
  "hacker", "cheating", "bug", "duplication", "abuse",
  "player-report", "other-issues"
]);

const RANKS = {
  vip: ["VIP", 10000],
  elite: ["ELITE", 20000],
  hero: ["HERO", 35000],
  legend: ["LEGEND", 50000],
  titan: ["TITAN", 75000],
  emperor: ["EMPEROR", 100000]
};

const STORE_PRODUCTS = {
  m1: ["1 Juta Coin", 3000, "money"],
  m5: ["5 Juta Coin", 15000, "money"],
  m10: ["10 Juta Coin", 30000, "money"],
  m25: ["25 Juta Coin", 75000, "money"],
  m50: ["50 Juta Coin", 150000, "money"],
  m100: ["100 Juta Coin", 300000, "money"],
  k_starter: ["Starter Kit", 5000, "kit"],
  k_warrior: ["Warrior Kit", 15000, "kit"],
  k_knight: ["Knight Kit", 25000, "kit"],
  k_assassin: ["Assassin Kit", 35000, "kit"],
  k_berserker: ["Berserker Kit", 50000, "kit"],
  k_phantom: ["Phantom Kit", 75000, "kit"],
  k_emperor: ["Emperor Kit", 100000, "kit"],
  k_immortal: ["Immortal Kit", 150000, "kit"]
};

const clean = (v, max = 100) =>
  String(v ?? "").replace(/[\u0000-\u001f\u007f]/g, "")
    .replace(/<[^>]*>/g, "").trim().slice(0, max);

const json = (data, status = 200, headers = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json", ...headers }
  });

const randomHex = (n = 8) => {
  const bytes = new Uint8Array(n);
  crypto.getRandomValues(bytes);
  return [...bytes].map(x => x.toString(16).padStart(2, "0")).join("").toUpperCase();
};

const ticketId = () => {
  const alphabet = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
  const bytes = new Uint8Array(5);
  crypto.getRandomValues(bytes);
  return "BRZ-" + [...bytes].map(x => alphabet[x % alphabet.length]).join("");
};

async function discord(env, path, method = "GET", body) {
  const response = await fetch(API + path, {
    method,
    headers: {
      Authorization: `Bot ${env.DISCORD_BOT_TOKEN}`,
      "Content-Type": "application/json"
    },
    body: body === undefined ? undefined : JSON.stringify(body)
  });

  if (!response.ok) {
    const detail = await response.text();
    console.error("Discord API:", response.status, detail.slice(0, 500));
    throw new Error("Discord API gagal (" + response.status + "): " + detail.slice(0, 700));
  }

  if (response.status === 204) return null;
  return response.json();
}

function reportEmbed(report, meta) {
  const status = {
    pending: "MENUNGGU DITERIMA",
    accepted: "DITERIMA",
    reviewing: "DITINJAU",
    decided: "KEPUTUSAN DIBUAT",
    done: "SELESAI"
  };

  return {
    title: `LAPORAN PEMAIN • ${meta.ticketId}`,
    description: report.description,
    color: meta.status === "done" ? 7829367 : 14704725,
    fields: [
      { name: "Pelapor", value: report.reporter || "Tidak disebutkan", inline: true },
      { name: "Pemain dilaporkan", value: report.suspect || "Tidak disebutkan", inline: true },
      { name: "Kategori", value: report.category, inline: true },
      { name: "Tingkat", value: report.severity || "Tidak ditentukan", inline: true },
      { name: "Judul", value: report.title, inline: false },
      { name: "Jenis bukti", value: report.evidenceTypes.join(", ") || "Tidak disebutkan", inline: true },
      { name: "Waktu kejadian", value: report.occurredAt || "Tidak disebutkan", inline: true },
      { name: "Bukti", value: report.evidence || "Tidak disertakan", inline: false },
      { name: "Info tambahan", value: report.extra || "—", inline: true },
      { name: "Status", value: status[meta.status] || meta.status, inline: true },
      {
        name: "Keputusan",
        value: meta.decision
          ? `${meta.decision.outcome}\n${meta.decision.message}`.slice(0, 1024)
          : "Belum ada keputusan",
        inline: false
      }
    ],
    footer: { text: `BrezzSMP | ${meta.ticketId}` },
    timestamp: meta.createdAt
  };
}

function reportButtons(meta) {
  const disabled = meta.status === "done";
  const button = (id, label, style, off) => ({
    type: 2, style, custom_id: id, label, disabled: Boolean(off)
  });

  return [
    {
      type: 1,
      components: [
        button(`report:accept:${meta.ticketId}`, "TERIMA LAPORAN", 1, disabled || meta.status !== "pending"),
        button(`report:review:${meta.ticketId}`, "MULAI TINJAU", 2, disabled || meta.status !== "accepted"),
        button(`report:decision:${meta.ticketId}:sanction`, "BERI SANKSI", 4, disabled || meta.status !== "reviewing"),
        button(`report:decision:${meta.ticketId}:none`, "TIDAK ADA SANKSI", 2, disabled || meta.status !== "reviewing")
      ]
    },
    {
      type: 1,
      components: [
        button(`report:done:${meta.ticketId}`, "DONE", 3, disabled || meta.status !== "decided")
      ]
    }
  ];
}

function decisionModal(id, kind) {
  const sanction = kind === "sanction";
  const components = [];

  if (sanction) {
    components.push({
      type: 1,
      components: [{
        type: 4,
        custom_id: "penalty_type",
        label: "Jenis hukuman",
        style: 1,
        max_length: 100,
        required: true,
        placeholder: "Contoh: Peringatan / Ban sementara"
      }]
    });
  }

  components.push({
    type: 1,
    components: [{
      type: 4,
      custom_id: "decision_message",
      label: sanction ? "Pesan untuk pelapor" : "Alasan tidak ada sanksi",
      style: 2,
      max_length: 900,
      required: true
    }]
  });

  return {
    type: 9,
    data: {
      custom_id: `reportmodal:${kind}:${id}`,
      title: sanction ? "Keputusan: Beri Sanksi" : "Keputusan: Tidak Ada Sanksi",
      components
    }
  };
}

function ephemeral(content) {
  return { type: 4, data: { content, flags: 64 } };
}

async function saveReport(env, report, meta) {
  await env.BREZZSMP_DATA.put(
    `report:${meta.ticketId}`,
    JSON.stringify({ report, meta })
  );
}

async function getReport(env, id) {
  const raw = await env.BREZZSMP_DATA.get(`report:${id}`);
  return raw ? JSON.parse(raw) : null;
}

async function listReports(env) {
  const listed = await env.BREZZSMP_DATA.list({ prefix: "report:", limit: 1000 });
  const reports = [];

  for (const key of listed.keys) {
    const record = await getReport(env, key.name.slice(7));
    if (record && record.meta.status !== "done") {
      reports.push(publicReport(record.meta));
    }
  }

  return reports;
}

function publicReport(meta) {
  return {
    ticketId: meta.ticketId,
    status: meta.status,
    createdAt: meta.createdAt,
    updatedAt: meta.updatedAt,
    acceptedAt: meta.acceptedAt,
    reviewingAt: meta.reviewingAt,
    decisionAt: meta.decisionAt,
    doneAt: meta.doneAt,
    decision: meta.decision ? {
      outcome: meta.decision.outcome,
      message: meta.decision.message,
      penalty: meta.decision.penalty
    } : null,
    category: meta.category
  };
}

async function rateLimit(request, env) {
  const ip = request.headers.get("CF-Connecting-IP") || "unknown";
  const key = `ratelimit:${ip}`;
  const current = Number(await env.BREZZSMP_DATA.get(key) || 0);

  if (current >= 3) return false;

  await env.BREZZSMP_DATA.put(key, String(current + 1), {
    expirationTtl: 60
  });

  return true;
}

async function createReport(request, env) {
  if (!(await rateLimit(request, env))) {
    return json({ ok: false, error: "Terlalu banyak permintaan. Coba lagi nanti." }, 429);
  }

  const input = await request.json();
  const report = {
    reporter: clean(input.reporter, 16),
    suspect: clean(input.suspect, 16),
    category: clean(input.category ?? input.cat, 40).toLowerCase(),
    severity: clean(input.severity ?? input.sev, 20),
    title: clean(input.title, 100),
    description: clean(input.description ?? input.msg, 1200),
    evidence: clean(input.evidence, 500),
    extra: clean(input.extra, 180),
    occurredAt: clean(input.occurredAt ?? input.when, 40),
    evidenceTypes: Array.isArray(input.evidenceTypes ?? input.ev)
      ? (input.evidenceTypes ?? input.ev).slice(0, 8).map(v => clean(v, 30))
      : []
  };

  if (!NAME_RE.test(report.reporter)) throw new Error("Nama pelapor tidak valid.");
  if (report.suspect && !NAME_RE.test(report.suspect)) throw new Error("Username pemain tidak valid.");
  if (!CATEGORIES.has(report.category)) throw new Error("Kategori laporan tidak valid.");
  if (!report.title) throw new Error("Judul laporan wajib diisi.");
  if (report.description.length < 20) throw new Error("Deskripsi minimal 20 karakter.");

  if (report.evidence) {
    const url = new URL(report.evidence);
    if (!["http:", "https:"].includes(url.protocol)) throw new Error("Link bukti tidak valid.");
  }

  if (report.occurredAt && Number.isNaN(Date.parse(report.occurredAt))) {
    throw new Error("Waktu kejadian tidak valid.");
  }

  const id = ticketId();
  const now = new Date().toISOString();
  const meta = {
    ticketId: id,
    status: "pending",
    category: report.category,
    createdAt: now,
    updatedAt: now,
    acceptedAt: null,
    reviewingAt: null,
    decisionAt: null,
    doneAt: null,
    deleteAt: null,
    decision: null,
    staffHistory: []
  };

  const message = await discord(
    env,
    `/channels/${env.DISCORD_REPORT_CHANNEL_ID}/messages`,
    "POST",
    { embeds: [reportEmbed(report, meta)], components: reportButtons(meta) }
  );

  meta.messageId = message.id;
  await saveReport(env, report, meta);

  return json({
    ok: true,
    ticketId: id,
    status: "pending",
    createdAt: now
  }, 201);
}

async function prepareOrder(input, env) {
  const productId = clean(input.rank, 30).toLowerCase();
  const productType = clean(input.type || "rank", 10).toLowerCase();
  const item = productType === "rank" ? RANKS[productId] : STORE_PRODUCTS[productId];

  if (!item ||
      (productType !== "rank" && item[2] !== productType) ||
      clean(input.rankName, 30).toUpperCase() !== item[0].toUpperCase() ||
      Number(input.price) !== item[1]) {
    throw new Error("Produk atau harga tidak valid.");
  }

  const id = "BRZO-" + randomHex(8);
  const expiresAt = Date.now() + 15 * 60 * 1000;

  await env.BREZZSMP_DATA.put(
    `order:${id}`,
    JSON.stringify({ rank: item[0], price: item[1], type: productType, expiresAt }),
    { expirationTtl: 900 }
  );

  return json({
    ok: true,
    orderId: id,
    expiresAt: new Date(expiresAt).toISOString()
  }, 201);
}

async function createOrder(input, env) {
  const id = clean(input.orderId, 30);
  const reservationRaw = await env.BREZZSMP_DATA.get(`order:${id}`);

  if (!reservationRaw) {
    throw new Error("ID pesanan tidak valid atau sudah kedaluwarsa.");
  }

  const reservation = JSON.parse(reservationRaw);
  const username = clean(input.username, 16);
  const rank = clean(input.rankName ?? input.rank, 30);
  const price = Number(input.price);

  if (!NAME_RE.test(username)) throw new Error("Username Minecraft tidak valid.");
  const type = clean(input.type || "rank", 10).toLowerCase();
  if (rank !== reservation.rank || price !== reservation.price ||
      type !== (reservation.type || "rank")) {
    throw new Error("Data pesanan tidak cocok dengan reservasi.");
  }

  await env.BREZZSMP_DATA.delete(`order:${id}`);

  const embed = {
    title: `PESANAN TOKO BARU • ${id}`,
    color: 14002255,
    fields: [
      { name: "Minecraft username", value: username, inline: true },
      { name: "Produk (" + type.toUpperCase() + ")", value: rank, inline: true },
      { name: "Harga", value: `Rp${price.toLocaleString("id-ID")}`, inline: true },
      { name: "Metode", value: clean(input.method || "QRIS", 20), inline: true },
      { name: "Status pembayaran", value: "MENUNGGU VERIFIKASI STAFF — BELUM DIBAYAR" }
    ],
    footer: { text: `BrezzSMP Store | ${id} | Verifikasi pembayaran manual.` },
    timestamp: new Date().toISOString()
  };

  await discord(
    env,
    `/channels/${env.DISCORD_ORDER_CHANNEL_ID}/messages`,
    "POST",
    { embeds: [embed] }
  );

  return json({
    ok: true,
    orderId: id,
    status: "pending_verification",
    message: "Pesanan diteruskan untuk verifikasi staff."
  }, 201);
}

async function handleReportInteraction(interaction, env) {
  const data = interaction.data || {};
  const customId = data.custom_id || "";
  const member = interaction.member;
  const roles = member?.roles || [];

  if (!roles.includes(env.DISCORD_STAFF_ROLE_ID)) {
    return ephemeral("Kamu tidak memiliki izin staff untuk mengelola laporan.");
  }

  const buttonMatch = customId.match(
    /^report:(accept|review|decision|done):(BRZ-[A-Z0-9]{5})(?::(sanction|none))?$/
  );

  const modalMatch = customId.match(
    /^reportmodal:(sanction|none):(BRZ-[A-Z0-9]{5})$/
  );

  if (interaction.type === 3 && buttonMatch) {
    const [, action, id, decisionType] = buttonMatch;

    if (action === "decision") {
      return decisionModal(id, decisionType);
    }

    const record = await getReport(env, id);
    if (!record) return ephemeral("Ticket tidak ditemukan.");

    const { report, meta } = record;
    const now = new Date().toISOString();

    if (action === "accept" && meta.status === "pending") {
      meta.status = "accepted";
      meta.acceptedAt = now;
    } else if (action === "review" && meta.status === "accepted") {
      meta.status = "reviewing";
      meta.reviewingAt = now;
    } else if (action === "done" && meta.status === "decided") {
      meta.status = "done";
      meta.doneAt = now;
      meta.deleteAt = new Date(Date.now() + 5 * 60 * 1000).toISOString();
    } else {
      return ephemeral("Aksi tidak sesuai dengan status laporan saat ini.");
    }

    meta.updatedAt = now;
    meta.staffHistory.push({
      action,
      staffId: interaction.member.user.id,
      at: now
    });

    await discord(
      env,
      `/channels/${env.DISCORD_REPORT_CHANNEL_ID}/messages/${meta.messageId}`,
      "PATCH",
      { embeds: [reportEmbed(report, meta)], components: reportButtons(meta) }
    );

    await saveReport(env, report, meta);

    return ephemeral(
      action === "done"
        ? "Laporan selesai. Pesan dijadwalkan dihapus dalam 5 menit."
        : "Status laporan berhasil diperbarui."
    );
  }

  if (interaction.type === 5 && modalMatch) {
    const [, decisionType, id] = modalMatch;
    const record = await getReport(env, id);

    if (!record) return ephemeral("Ticket tidak ditemukan.");
    if (record.meta.status !== "reviewing" || record.meta.decision) {
      return ephemeral("Laporan tidak sedang menunggu keputusan.");
    }

    const values = {};
    for (const row of data.components || []) {
      for (const component of row.components || []) {
        values[component.custom_id] = component.value;
      }
    }

    const message = clean(values.decision_message, 900);
    const penalty = clean(values.penalty_type, 100);

    if (!message || (decisionType === "sanction" && !penalty)) {
      return ephemeral("Isi keputusan belum lengkap.");
    }

    const now = new Date().toISOString();
    record.meta.status = "decided";
    record.meta.decisionAt = now;
    record.meta.updatedAt = now;
    record.meta.decision = {
      outcome: decisionType === "sanction" ? "SANKSI DIBERIKAN" : "TIDAK ADA SANKSI",
      message,
      penalty: decisionType === "sanction" ? penalty : null,
      staffId: interaction.member.user.id,
      decidedAt: now
    };

    record.meta.staffHistory.push({
      action: "decision",
      staffId: interaction.member.user.id,
      at: now
    });

    await discord(
      env,
      `/channels/${env.DISCORD_REPORT_CHANNEL_ID}/messages/${record.meta.messageId}`,
      "PATCH",
      {
        embeds: [reportEmbed(record.report, record.meta)],
        components: reportButtons(record.meta)
      }
    );

    await saveReport(env, record.report, record.meta);
    return ephemeral("Keputusan staff berhasil disimpan.");
  }

  return ephemeral("Interaksi tidak dikenali.");
}

async function handleInteraction(request, env, ctx) {
  const signature = request.headers.get("X-Signature-Ed25519");
  const timestamp = request.headers.get("X-Signature-Timestamp");
  const body = await request.text();

  if (!signature || !timestamp ||
      !(await verifyKey(body, signature, timestamp, env.DISCORD_PUBLIC_KEY))) {
    return new Response("Invalid request signature", { status: 401 });
  }

  const interaction = JSON.parse(body);

  if (interaction.type === 1) {
    return Response.json({ type: 1 });
  }

  if (interaction.type !== 3 && interaction.type !== 5) {
    return Response.json(ephemeral("Interaksi belum didukung."));
  }

  const roles = interaction.member?.roles || [];
  if (!roles.includes(env.DISCORD_STAFF_ROLE_ID)) {
    return Response.json(ephemeral("Kamu tidak memiliki izin staff untuk mengelola laporan."));
  }

  const customId = interaction.data?.custom_id || "";

  // Tombol keputusan harus langsung menampilkan modal.
  if (interaction.type === 3 && customId.startsWith("report:decision:")) {
    try {
      return Response.json(await handleReportInteraction(interaction, env));
    } catch (error) {
      console.error("Decision modal error:", error);
      return Response.json(ephemeral("Gagal membuka formulir keputusan."));
    }
  }

  if (
    (interaction.type === 3 && !customId.startsWith("report:")) ||
    (interaction.type === 5 && !customId.startsWith("reportmodal:"))
  ) {
    return Response.json(ephemeral("Interaksi tidak dikenali."));
  }

  // Akui interaksi sekarang, proses Discord/KV di background.
  const task = (async () => {
    try {
      const result = await handleReportInteraction(interaction, env);

      // Modal submit memakai deferred ephemeral reply.
      if (interaction.type === 5) {
        const content = result?.data?.content || "Keputusan staff berhasil diproses.";
        await fetch(
          `https://discord.com/api/v10/webhooks/${interaction.application_id}/${interaction.token}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ content, flags: 64 })
          }
        );
      }
    } catch (error) {
      console.error("Background interaction error:", error);

      if (interaction.type === 5) {
        await fetch(
          `https://discord.com/api/v10/webhooks/${interaction.application_id}/${interaction.token}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              content: "Terjadi kesalahan saat memproses keputusan. Silakan coba lagi.",
              flags: 64
            })
          }
        ).catch(e => console.error("Interaction follow-up failed:", e));
      }
    }
  })();

  ctx.waitUntil(task);

  if (interaction.type === 3) {
    return Response.json({ type: 6 });
  }

  return Response.json({ type: 5, data: { flags: 64 } });
}

async function apiRequest(request, env) {
  const url = new URL(request.url);
  const origin = request.headers.get("Origin");
  const allowedOrigin = env.WEBSITE_ORIGIN || "https://itzbrezzx.github.io";

  if (origin && origin !== allowedOrigin) {
    return json({ ok: false, error: "Origin tidak diizinkan." }, 403);
  }

  const cors = {
    "Access-Control-Allow-Origin": allowedOrigin,
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Cache-Control": "no-store"
  };

  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: cors });
  }

  try {
    let response;

    if (url.pathname === "/api/health" && request.method === "GET") {
      response = json({ ok: true, service: "BrezzSMP Worker" });
    } else if (url.pathname === "/api/reports" && request.method === "GET") {
      const reports = await listReports(env);
      response = json({
        ok: true,
        reports,
        count: reports.length,
        updatedAt: new Date().toISOString()
      });
    } else if (url.pathname === "/api/reports" && request.method === "POST") {
      if (Number(request.headers.get("Content-Length") || 0) > 12000) {
        return json({ ok: false, error: "Payload terlalu besar." }, 413, cors);
      }
      response = await createReport(request, env);
    } else if (url.pathname.startsWith("/api/reports/") && request.method === "GET") {
      const id = url.pathname.split("/").pop();
      if (!/^BRZ-[A-Z0-9]{5}$/.test(id)) {
        response = json({ ok: false, error: "Invalid ticket ID." }, 400);
      } else {
        const record = await getReport(env, id);
        response = !record || record.meta.status === "done"
          ? json({ ok: false, error: "Ticket not found or expired." }, 404)
          : json({ ok: true, report: publicReport(record.meta) });
      }
    } else if (url.pathname === "/api/orders/prepare" && request.method === "POST") {
      if (!(await rateLimit(request, env))) {
        response = json({ ok: false, error: "Terlalu banyak permintaan." }, 429);
      } else {
        response = await prepareOrder(await request.json(), env);
      }
    } else if (url.pathname === "/api/orders" && request.method === "POST") {
      if (!(await rateLimit(request, env))) {
        response = json({ ok: false, error: "Terlalu banyak permintaan." }, 429);
      } else {
        response = await createOrder(await request.json(), env);
      }
    } else {
      response = json({ ok: false, error: "Not found." }, 404);
    }

    const headers = new Headers(response.headers);
    for (const [key, value] of Object.entries(cors)) headers.set(key, value);

    return new Response(response.body, {
      status: response.status,
      headers
    });
  } catch (error) {
    console.error(error);
    return json({ ok: false, error: error.message || "Internal server error." }, 400, cors);
  }
}

async function cleanup(env) {
  const listed = await env.BREZZSMP_DATA.list({ prefix: "report:", limit: 1000 });

  for (const key of listed.keys) {
    const id = key.name.slice(7);
    const record = await getReport(env, id);

    if (!record || record.meta.status !== "done" ||
        !record.meta.deleteAt || Date.parse(record.meta.deleteAt) > Date.now()) {
      continue;
    }

    try {
      await discord(
        env,
        `/channels/${env.DISCORD_REPORT_CHANNEL_ID}/messages/${record.meta.messageId}`,
        "DELETE"
      );
    } catch (error) {
      console.error("Delete report failed:", id, error.message);
    }

    await env.BREZZSMP_DATA.delete(key.name);
  }
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    if (url.pathname === "/discord/interactions" && request.method === "POST") {
      return handleInteraction(request, env, ctx);
    }

    return apiRequest(request, env);
  },

  async scheduled(_event, env, ctx) {
    ctx.waitUntil(cleanup(env));
  }
};
