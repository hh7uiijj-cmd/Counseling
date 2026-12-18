import crypto from "crypto";
import { thaiDateLabel } from "@/lib/dates";

const LINE_API_BASE = "https://api.line.me/v2/bot";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type LineMessage = Record<string, any>;

function channelAccessToken() {
  return process.env.LINE_CHANNEL_ACCESS_TOKEN;
}

export function isLineConfigured() {
  return Boolean(
    process.env.LINE_CHANNEL_ACCESS_TOKEN && process.env.LINE_GROUP_ID
  );
}

export function verifyLineSignature(rawBody: string, signature: string | null) {
  const secret = process.env.LINE_CHANNEL_SECRET;
  if (!secret || !signature) return false;
  const hash = crypto.createHmac("sha256", secret).update(rawBody).digest("base64");
  return hash === signature;
}

async function callLineApi(path: string, body: unknown) {
  const token = channelAccessToken();
  if (!token) {
    console.warn("LINE_CHANNEL_ACCESS_TOKEN not set; skipping LINE API call");
    return { ok: false, skipped: true };
  }
  const res = await fetch(`${LINE_API_BASE}${path}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const text = await res.text();
    console.error(`LINE API error ${res.status}: ${text}`);
    return { ok: false, status: res.status, body: text };
  }
  return { ok: true };
}

/** Thai explanation of a failed LINE API call, shown to the admin (includes LINE's own message). */
export function describeLineError(result: { status?: number; body?: string; skipped?: boolean }) {
  if (result.skipped) return "ยังไม่ได้ตั้งค่า LINE_CHANNEL_ACCESS_TOKEN หรือ LINE_GROUP_ID";
  let detail = "";
  try {
    const j = JSON.parse(result.body ?? "{}");
    detail = [j.message, ...(Array.isArray(j.details) ? j.details.map((d: { message?: string }) => d.message) : [])]
      .filter(Boolean)
      .join(" / ");
  } catch {
    detail = (result.body ?? "").slice(0, 200);
  }
  const hint =
    result.status === 401
      ? "Channel access token ไม่ถูกต้องหรือหมดอายุ (ออก token ใหม่ที่ LINE Developers > Messaging API > Channel access token แล้วแก้ใน Vercel + Redeploy)"
      : result.status === 429
        ? "ส่งข้อความเกินโควตารายเดือนของบัญชี LINE Official Account (หรือส่งถี่เกินไป) รอเดือนหน้า หรือดูโควตาที่ LINE Official Account Manager"
        : result.status === 403
          ? "บอทไม่มีสิทธิ์ส่งไปยังกลุ่มนี้ (บอทอาจถูกลบออกจากกลุ่ม หรือ LINE_GROUP_ID ไม่ใช่กลุ่มของบอทตัวนี้)"
          : result.status === 400
            ? "LINE_GROUP_ID หรือรูปแบบข้อความไม่ถูกต้อง (Group ID ต้องขึ้นต้นด้วย C และยาว 33 ตัวอักษร)"
            : "ส่งไม่สำเร็จ";
  return `${hint}${detail ? ` · LINE ตอบว่า: ${detail}` : ""}${result.status ? ` (HTTP ${result.status})` : ""}`;
}

export async function pushMessageToGroup(messages: LineMessage[]) {
  const to = process.env.LINE_GROUP_ID;
  if (!to) {
    console.warn("LINE_GROUP_ID not set; skipping LINE push");
    return { ok: false, skipped: true };
  }
  return callLineApi("/message/push", { to, messages });
}

/** Push to one person's 1:1 chat. Counts as 1 message (a group push counts once per member). */
export async function pushMessageToUser(userId: string, messages: LineMessage[]) {
  return callLineApi("/message/push", { to: userId, messages });
}

export async function replyMessage(replyToken: string, messages: LineMessage[]) {
  return callLineApi("/message/reply", { replyToken, messages });
}

/** Build a text message that @-mentions LINE accounts, followed by `suffix`. */
export function buildMentionTextMessage(
  people: { name: string; lineUserId: string }[],
  suffix: string
) {
  let text = "";
  const mentionees: { index: number; length: number; type: "user"; userId: string }[] = [];
  for (const c of people) {
    const mentionText = `@${c.name}`;
    mentionees.push({
      index: text.length,
      length: mentionText.length,
      type: "user",
      userId: c.lineUserId,
    });
    text += `${mentionText} `;
  }
  text += suffix;
  return mentionees.length > 0
    ? { type: "text", text, mention: { mentionees } }
    : { type: "text", text: suffix };
}

/** Build a text message that @-mentions the counselors' LINE accounts for new booking alerts. */
export function buildCounselorMentionMessage(
  counselors: { name: string; lineUserId: string }[]
) {
  return buildMentionTextMessage(
    counselors,
    "มีการจองคิวใหม่เข้ามา กรุณาตรวจสอบและกดยืนยัน 🔔"
  );
}

/**
 * Verify a LIFF ID token with LINE and return the user's LINE user ID (`sub`).
 * The LINE Login channel must be in the same provider as the Messaging API channel,
 * otherwise this ID differs from the one used for @-mentions in the group.
 */
export async function verifyLineIdToken(idToken: string) {
  const clientId = process.env.LINE_LOGIN_CHANNEL_ID;
  if (!clientId) {
    console.warn("LINE_LOGIN_CHANNEL_ID not set; cannot verify LIFF ID token");
    return null;
  }
  const res = await fetch("https://api.line.me/oauth2/v2.1/verify", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ id_token: idToken, client_id: clientId }),
  });
  if (!res.ok) {
    console.error(`LINE id_token verify failed ${res.status}: ${await res.text()}`);
    return null;
  }
  const data = (await res.json()) as { sub?: unknown };
  return typeof data.sub === "string" ? { userId: data.sub } : null;
}

/** Card announcing that shift sign-up is open, with a button that opens the LIFF sign-up page. */
export function buildSignupFlexMessage(params: { signupUrl: string; note?: string }) {
  return {
    type: "flex",
    altText: "เปิดลงเวรโครงการเพื่อนวัยใส กดเพื่อลงเวร",
    contents: {
      type: "bubble",
      size: "mega",
      header: {
        type: "box",
        layout: "vertical",
        backgroundColor: "#2563eb",
        paddingAll: "16px",
        contents: [
          { type: "text", text: "📢 เปิดลงเวรแล้ว", color: "#ffffff", weight: "bold", size: "lg" },
          { type: "text", text: "โครงการเพื่อนวัยใส", color: "#dbeafe", size: "sm" },
        ],
      },
      body: {
        type: "box",
        layout: "vertical",
        spacing: "sm",
        contents: [
          {
            type: "text",
            text: "เลือกวันศุกร์และช่วงเวลา แล้วกดที่นั่งว่างเพื่อลงชื่อ (1 ช่วงเวลามี 2 ที่นั่ง)",
            wrap: true,
            size: "sm",
          },
          ...(params.note
            ? [{ type: "text", text: params.note, wrap: true, size: "sm", color: "#dc2626", margin: "md" }]
            : []),
        ],
      },
      footer: {
        type: "box",
        layout: "vertical",
        contents: [
          {
            type: "button",
            style: "primary",
            color: "#2563eb",
            action: { type: "uri", label: "ลงเวร", uri: params.signupUrl },
          },
        ],
      },
    },
  };
}

export function buildBookingFlexMessage(params: {
  bookingId: string;
  counselorName: string;
  clientName: string;
  studentId?: string | null;
  affiliationLabel: string;
  affiliation: string;
  clientEmail?: string | null;
  clientPhone: string;
  lineId: string;
  consultationFormat: string;
  topic?: string | null;
  note?: string | null;
  dateKey: string;
  startTime: string;
  endTime: string;
}) {
  const day = new Intl.DateTimeFormat("th-TH", {
    timeZone: "Asia/Bangkok",
    day: "numeric",
  }).format(new Date(`${params.dateKey}T00:00:00+07:00`));
  const monthShort = new Intl.DateTimeFormat("th-TH", {
    timeZone: "Asia/Bangkok",
    month: "short",
  }).format(new Date(`${params.dateKey}T00:00:00+07:00`));

  const baseUrl = process.env.APP_BASE_URL;
  const hasValidBaseUrl = Boolean(baseUrl && /^https?:\/\//.test(baseUrl));

  return {
    type: "flex",
    altText: `มีการจองใหม่: ${params.clientName} วันที่ ${thaiDateLabel(params.dateKey)} เวลา ${params.startTime}`,
    contents: {
      type: "bubble",
      size: "mega",
      header: {
        type: "box",
        layout: "horizontal",
        backgroundColor: "#2563eb",
        paddingAll: "16px",
        contents: [
          {
            type: "box",
            layout: "vertical",
            width: "72px",
            backgroundColor: "#ffffff",
            cornerRadius: "8px",
            paddingAll: "8px",
            contents: [
              {
                type: "text",
                text: monthShort,
                align: "center",
                size: "xs",
                color: "#2563eb",
                weight: "bold",
              },
              {
                type: "text",
                text: day,
                align: "center",
                size: "xxl",
                color: "#111827",
                weight: "bold",
              },
            ],
          },
          {
            type: "box",
            layout: "vertical",
            margin: "md",
            justifyContent: "center",
            contents: [
              {
                type: "text",
                text: "มีการจองคิวปรึกษาใหม่",
                color: "#ffffff",
                weight: "bold",
                size: "md",
                wrap: true,
              },
              {
                type: "text",
                text: `${params.startTime} - ${params.endTime} น.`,
                color: "#dbeafe",
                size: "sm",
              },
            ],
          },
        ],
      },
      body: {
        type: "box",
        layout: "vertical",
        spacing: "sm",
        contents: [
          lineField("ผู้ให้คำปรึกษา", params.counselorName),
          lineField("ผู้ขอรับคำปรึกษา", params.clientName),
          ...(params.studentId ? [lineField("เลขระเบียน", params.studentId)] : []),
          lineField(params.affiliationLabel, params.affiliation),
          lineField("รูปแบบ", params.consultationFormat),
          ...(params.clientEmail ? [lineField("อีเมล", params.clientEmail)] : []),
          lineField("เบอร์ติดต่อ", params.clientPhone),
          lineField("LINE ID", params.lineId),
          ...(params.topic ? [lineField("หัวข้อ", params.topic)] : []),
          ...(params.note
            ? [lineField("รายละเอียดเพิ่มเติม", params.note.length > 300 ? `${params.note.slice(0, 300)}…` : params.note)]
            : []),
          lineField("สถานะ", "รอการยืนยัน"),
        ],
      },
      footer: {
        type: "box",
        layout: "vertical",
        spacing: "sm",
        contents: [
          {
            type: "box",
            layout: "horizontal",
            spacing: "sm",
            contents: [
              {
                type: "button",
                style: "primary",
                color: "#16a34a",
                action: {
                  type: "postback",
                  label: "ยืนยัน",
                  data: `action=confirm&bookingId=${params.bookingId}`,
                  displayText: "✅ ยืนยันการจองนี้",
                },
              },
              {
                type: "button",
                style: "primary",
                color: "#dc2626",
                action: {
                  type: "postback",
                  label: "ยกเลิก",
                  data: `action=cancel&bookingId=${params.bookingId}`,
                  displayText: "❌ ยกเลิกการจองนี้",
                },
              },
            ],
          },
          ...(hasValidBaseUrl
            ? [
                {
                  type: "button",
                  style: "secondary",
                  action: {
                    type: "uri",
                    label: "เปิดระบบจัดการการจอง",
                    uri: `${baseUrl}/admin/bookings`,
                  },
                },
              ]
            : []),
        ],
      },
    },
  };
}

/** Swipeable list of booking cards (max 12 per LINE), each with its own confirm/cancel buttons. */
export function buildBookingCarouselMessage(bookings: Parameters<typeof buildBookingFlexMessage>[0][]) {
  const bubbles = bookings.slice(0, 12).map((b) => buildBookingFlexMessage(b).contents);
  return {
    type: "flex",
    altText: `มีคิวรอยืนยัน ${bookings.length} คิว`,
    contents: { type: "carousel", contents: bubbles },
  };
}

function lineField(label: string, value: string) {
  return {
    type: "box",
    layout: "baseline",
    spacing: "sm",
    contents: [
      { type: "text", text: label, color: "#6b7280", size: "sm", flex: 3 },
      { type: "text", text: value, color: "#111827", size: "sm", flex: 5, wrap: true },
    ],
  };
}

const STATUS_LABELS: Record<string, string> = {
  PENDING: "รอการยืนยัน",
  CONFIRMED: "ยืนยันแล้ว ✅",
  CANCELLED: "ยกเลิกแล้ว ❌",
  COMPLETED: "เสร็จสิ้น",
};

export function buildStatusUpdateMessage(params: {
  clientName: string;
  counselorName: string;
  dateKey: string;
  startTime: string;
  endTime: string;
  status: string;
}) {
  const statusLabel = STATUS_LABELS[params.status] || params.status;
  return {
    type: "text",
    text: [
      "📌 อัปเดตสถานะการจอง",
      `ผู้จอง: ${params.clientName}`,
      `ผู้ให้คำปรึกษา: ${params.counselorName}`,
      `วันที่: ${thaiDateLabel(params.dateKey)}`,
      `เวลา: ${params.startTime}-${params.endTime} น.`,
      `สถานะใหม่: ${statusLabel}`,
    ].join("\n"),
  };
}

export function buildScheduleFlexMessage(params: {
  dateKey: string;
  items: {
    counselorName: string;
    counselorColor: string;
    startTime: string;
    endTime: string;
    status: "available" | "booked";
    clientName?: string;
  }[];
}) {
  const label = thaiDateLabel(params.dateKey);
  const bubbles = params.items.length
    ? params.items.map((item) => ({
        type: "box",
        layout: "horizontal",
        spacing: "md",
        contents: [
          {
            type: "box",
            layout: "vertical",
            width: "6px",
            backgroundColor: item.counselorColor,
            cornerRadius: "4px",
            contents: [{ type: "filler" }],
          },
          {
            type: "box",
            layout: "vertical",
            contents: [
              {
                type: "text",
                text: `${item.startTime}-${item.endTime}  ${item.counselorName}`,
                size: "sm",
                weight: "bold",
                wrap: true,
              },
              {
                type: "text",
                text:
                  item.status === "booked"
                    ? `จองแล้ว: ${item.clientName ?? "-"}`
                    : "ว่าง",
                size: "xs",
                color: item.status === "booked" ? "#dc2626" : "#16a34a",
              },
            ],
          },
        ],
      }))
    : [
        {
          type: "text",
          text: "ไม่มีคิวว่างในวันนี้",
          color: "#6b7280",
          size: "sm",
        },
      ];

  return {
    type: "flex",
    altText: `ตารางวันที่ ${label}`,
    contents: {
      type: "bubble",
      size: "mega",
      header: {
        type: "box",
        layout: "vertical",
        backgroundColor: "#2563eb",
        paddingAll: "16px",
        contents: [
          {
            type: "text",
            text: "ปฏิทินห้องให้คำปรึกษา",
            color: "#ffffff",
            weight: "bold",
          },
          { type: "text", text: label, color: "#dbeafe", size: "sm" },
        ],
      },
      body: {
        type: "box",
        layout: "vertical",
        spacing: "md",
        contents: bubbles,
      },
    },
  };
}
