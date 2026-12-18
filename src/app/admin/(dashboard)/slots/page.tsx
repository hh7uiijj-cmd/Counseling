"use client";

import { useEffect, useState } from "react";
import { dateKey } from "@/lib/calendarGrid";

const TODAY_KEY = (() => {
  const d = new Date();
  return dateKey(d.getFullYear(), d.getMonth() + 1, d.getDate());
})();

type Counselor = { id: string; name: string; active: boolean };
type Slot = {
  id: string;
  date: string;
  startsAt: string;
  endsAt: string;
  counselor: { id: string; name: string; color: string } | null;
  partner: { id: string; name: string } | null;
  booking: { status: string; clientName: string } | null;
};
type ClosedDate = { id: string; date: string; reason: string | null };

const WEEKDAYS = [
  { value: 1, label: "จ" },
  { value: 2, label: "อ" },
  { value: 3, label: "พ" },
  { value: 4, label: "พฤ" },
  { value: 5, label: "ศ" },
  { value: 6, label: "ส" },
  { value: 0, label: "อา" },
];

function formatDateTime(iso: string) {
  return new Intl.DateTimeFormat("th-TH", {
    timeZone: "Asia/Bangkok",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));
}

function formatDate(iso: string) {
  return new Intl.DateTimeFormat("th-TH", {
    timeZone: "Asia/Bangkok",
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(iso));
}

export default function SlotsPage() {
  const [counselors, setCounselors] = useState<Counselor[]>([]);
  const [slots, setSlots] = useState<Slot[]>([]);
  const [closedDates, setClosedDates] = useState<ClosedDate[]>([]);
  const [loading, setLoading] = useState(true);

  const [counselorId, setCounselorId] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [days, setDays] = useState<number[]>([1, 2, 3, 4, 5]);
  const [startTime, setStartTime] = useState("09:00");
  const [endTime, setEndTime] = useState("16:00");
  const [duration, setDuration] = useState(60);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const [rotStart, setRotStart] = useState("");
  const [rotEnd, setRotEnd] = useState("");
  const [rotDays, setRotDays] = useState<number[]>([5]);
  const [rotAmStart, setRotAmStart] = useState("09:00");
  const [rotAmEnd, setRotAmEnd] = useState("12:00");
  const [rotPmStart, setRotPmStart] = useState("13:00");
  const [rotPmEnd, setRotPmEnd] = useState("16:00");
  const [rotDuration, setRotDuration] = useState(60);
  const [rotMode, setRotMode] = useState<"rotation" | "open">("open");
  const [rotSubmitting, setRotSubmitting] = useState(false);
  const [rotMessage, setRotMessage] = useState<string | null>(null);

  const [closeDateInput, setCloseDateInput] = useState("");
  const [closeReason, setCloseReason] = useState("");

  function load() {
    Promise.all([
      fetch("/api/admin/counselors").then((r) => r.json()),
      fetch(`/api/admin/slots?from=${TODAY_KEY}`).then((r) => r.json()),
      fetch("/api/admin/closed-dates").then((r) => r.json()),
    ]).then(([c, s, cd]) => {
      setCounselors(c.counselors.filter((x: Counselor) => x.active));
      if (!counselorId && c.counselors.length > 0) setCounselorId(c.counselors[0].id);
      setSlots(s.slots);
      setClosedDates(cd.closedDates);
      setLoading(false);
    });
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function toggleDay(d: number) {
    setDays((prev) => (prev.includes(d) ? prev.filter((x) => x !== d) : [...prev, d]));
  }

  async function handleBulkCreate(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setMessage(null);
    const res = await fetch("/api/admin/slots", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        counselorId,
        startDate,
        endDate,
        daysOfWeek: days,
        startTime,
        endTime,
        slotDurationMinutes: duration,
      }),
    });
    setSubmitting(false);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setMessage(data.message || "เกิดข้อผิดพลาด กรุณาตรวจสอบข้อมูล");
      return;
    }
    setMessage(`สร้างคิวสำเร็จ ${data.created} คิว`);
    load();
  }

  async function handleRotation(e: React.FormEvent) {
    e.preventDefault();
    setRotSubmitting(true);
    setRotMessage(null);
    const windows = [
      { startTime: rotAmStart, endTime: rotAmEnd },
      { startTime: rotPmStart, endTime: rotPmEnd },
    ].filter((w) => w.startTime && w.endTime && w.startTime < w.endTime);
    const res = await fetch("/api/admin/slots", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        mode: rotMode,
        startDate: rotStart,
        endDate: rotEnd,
        daysOfWeek: rotDays,
        windows,
        slotDurationMinutes: rotDuration,
      }),
    });
    setRotSubmitting(false);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setRotMessage(data.message || "เกิดข้อผิดพลาด กรุณาตรวจสอบข้อมูล");
      return;
    }
    setRotMessage(
      rotMode === "rotation"
        ? `สร้างคิวสำเร็จ ${data.created} คิว (หมุนเวียน ${data.pairs} คู่)`
        : `สร้างเวรว่างสำเร็จ ${data.created} เวร ให้ผู้ให้คำปรึกษาลงชื่อเองได้ที่หน้าลงเวร`
    );
    load();
  }

  async function handleDeleteSlot(id: string) {
    const res = await fetch(`/api/admin/slots/${id}`, { method: "DELETE" });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      alert(data.message || "ไม่สามารถลบคิวนี้ได้");
      return;
    }
    load();
  }

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editMain, setEditMain] = useState("");
  const [editPartner, setEditPartner] = useState("");
  const [editError, setEditError] = useState<string | null>(null);

  function startEdit(s: Slot) {
    setEditingId(s.id);
    setEditMain(s.counselor?.id ?? "");
    setEditPartner(s.partner?.id ?? "");
    setEditError(null);
  }

  async function saveEdit(id: string) {
    setEditError(null);
    const res = await fetch(`/api/admin/slots/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ counselorId: editMain || null, partnerId: editPartner || null }),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      setEditError(data.message || "บันทึกไม่สำเร็จ");
      return;
    }
    setEditingId(null);
    load();
  }

  const [bulkCounselor, setBulkCounselor] = useState("");
  const [bulkDate, setBulkDate] = useState("");
  const [bulkMessage, setBulkMessage] = useState<string | null>(null);

  async function bulkDelete(payload: Record<string, string>, confirmText: string) {
    if (!confirm(confirmText)) return;
    setBulkMessage(null);
    const res = await fetch("/api/admin/slots", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setBulkMessage("ลบไม่สำเร็จ กรุณาลองใหม่");
      return;
    }
    setBulkMessage(
      `ลบแล้ว ${data.deleted} คิว` +
        (data.skipped ? ` (เก็บไว้ ${data.skipped} คิวที่มีการจองอยู่)` : "")
    );
    load();
  }

  async function handleAddClosedDate(e: React.FormEvent) {
    e.preventDefault();
    if (!closeDateInput) return;
    await fetch("/api/admin/closed-dates", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ date: closeDateInput, reason: closeReason || undefined }),
    });
    setCloseDateInput("");
    setCloseReason("");
    load();
  }

  async function handleRemoveClosedDate(id: string) {
    await fetch(`/api/admin/closed-dates/${id}`, { method: "DELETE" });
    load();
  }

  const upcomingSlots = slots.slice(0, 100);

  return (
    <div className="flex flex-col gap-8">
      <h1 className="text-xl font-semibold">จัดการคิวว่าง</h1>

      <section className="rounded-xl border border-black/10 p-4 dark:border-white/10">
        <h2 className="mb-1 font-medium">สร้างเวรทั้งช่วง (วันศุกร์ เช้า-บ่าย)</h2>
        <p className="mb-3 text-xs text-black/60 dark:text-white/65">
          เลือกว่าจะให้ระบบจัดคู่ให้เอง หรือสร้างเวรว่างให้ผู้ให้คำปรึกษาลงชื่อเอง (เวรละ 2 คน) ข้ามวันปิดทำการและเวลาที่มีคิวอยู่แล้ว
          เวรจะยังไม่เปิดให้ผู้ขอรับคำปรึกษาจองจนกว่าจะมีผู้ให้คำปรึกษาลงชื่อครบ 2 คน
        </p>
        <div className="mb-3 flex flex-wrap gap-4 text-sm">
          <label className="flex items-center gap-2">
            <input type="radio" checked={rotMode === "open"} onChange={() => setRotMode("open")} />
            สร้างเวรว่าง ให้ผู้ให้คำปรึกษาลงเอง (คนละ 1 ที่ รอครบ 2 คนจึงเปิดจอง)
          </label>
          <label className="flex items-center gap-2">
            <input type="radio" checked={rotMode === "rotation"} onChange={() => setRotMode("rotation")} />
            จัดคู่หมุนเวียนอัตโนมัติ (ใช้คู่ที่จับไว้ในหน้า &quot;ผู้ให้คำปรึกษา&quot;)
          </label>
        </div>
        <form onSubmit={handleRotation} className="flex flex-col gap-3">
          <div className="flex flex-wrap gap-3">
            <label className="text-sm">
              จากวันที่
              <input
                required
                type="date"
                value={rotStart}
                onChange={(e) => setRotStart(e.target.value)}
                className="mt-1 block field"
              />
            </label>
            <label className="text-sm">
              ถึงวันที่
              <input
                required
                type="date"
                value={rotEnd}
                onChange={(e) => setRotEnd(e.target.value)}
                className="mt-1 block field"
              />
            </label>
            <label className="text-sm">
              ความยาวแต่ละคิว (นาที)
              <input
                type="number"
                min={5}
                step={5}
                value={rotDuration}
                onChange={(e) => setRotDuration(Number(e.target.value))}
                className="mt-1 block w-28 field"
              />
            </label>
          </div>
          <div>
            <p className="mb-1 text-sm">วันในสัปดาห์</p>
            <div className="flex gap-2">
              {WEEKDAYS.map((d) => (
                <button
                  type="button"
                  key={d.value}
                  onClick={() =>
                    setRotDays((prev) =>
                      prev.includes(d.value) ? prev.filter((x) => x !== d.value) : [...prev, d.value]
                    )
                  }
                  className={[
                    "h-8 w-10 rounded-lg border text-xs",
                    rotDays.includes(d.value)
                      ? "border-brand-blue bg-brand-blue text-white"
                      : "border-black/20 dark:border-white/20",
                  ].join(" ")}
                >
                  {d.label}
                </button>
              ))}
            </div>
          </div>
          <div className="flex flex-wrap gap-3">
            <label className="text-sm">
              ช่วงเช้า เริ่ม
              <input type="time" value={rotAmStart} onChange={(e) => setRotAmStart(e.target.value)} className="mt-1 block field" />
            </label>
            <label className="text-sm">
              ช่วงเช้า สิ้นสุด
              <input type="time" value={rotAmEnd} onChange={(e) => setRotAmEnd(e.target.value)} className="mt-1 block field" />
            </label>
            <label className="text-sm">
              ช่วงบ่าย เริ่ม
              <input type="time" value={rotPmStart} onChange={(e) => setRotPmStart(e.target.value)} className="mt-1 block field" />
            </label>
            <label className="text-sm">
              ช่วงบ่าย สิ้นสุด
              <input type="time" value={rotPmEnd} onChange={(e) => setRotPmEnd(e.target.value)} className="mt-1 block field" />
            </label>
          </div>
          {rotMessage && <p className="text-sm text-brand-blue-dark">{rotMessage}</p>}
          <div>
            <button type="submit" disabled={rotSubmitting || rotDays.length === 0} className="btn btn-primary">
              {rotSubmitting ? "กำลังสร้าง..." : rotMode === "open" ? "สร้างเวรว่าง" : "สร้างคิวหมุนเวียน"}
            </button>
          </div>
        </form>
      </section>

      <details className="rounded-xl border border-black/10 p-4 dark:border-white/10">
        <summary className="cursor-pointer font-medium">
          ขั้นสูง: สร้างคิวรายบุคคล (ไม่ต้องใช้ ถ้าให้ผู้ให้คำปรึกษาลงเวรเอง)
        </summary>
        <form onSubmit={handleBulkCreate} className="mt-3 flex flex-col gap-3">
          <div className="flex flex-wrap gap-3">
            <label className="text-sm">
              ผู้ให้คำปรึกษา
              <select
                value={counselorId}
                onChange={(e) => setCounselorId(e.target.value)}
                className="mt-1 block field"
              >
                {counselors.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-sm">
              จากวันที่
              <input
                required
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="mt-1 block field"
              />
            </label>
            <label className="text-sm">
              ถึงวันที่
              <input
                required
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="mt-1 block field"
              />
            </label>
          </div>

          <div>
            <p className="mb-1 text-sm">วันในสัปดาห์ที่เปิดให้จอง</p>
            <div className="flex gap-2">
              {WEEKDAYS.map((d) => (
                <button
                  type="button"
                  key={d.value}
                  onClick={() => toggleDay(d.value)}
                  className={[
                    "h-8 w-10 rounded-lg border text-xs",
                    days.includes(d.value)
                      ? "border-brand-blue bg-brand-blue text-white"
                      : "border-black/20 dark:border-white/20",
                  ].join(" ")}
                >
                  {d.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap gap-3">
            <label className="text-sm">
              เวลาเริ่ม
              <input
                type="time"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className="mt-1 block field"
              />
            </label>
            <label className="text-sm">
              เวลาสิ้นสุด
              <input
                type="time"
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                className="mt-1 block field"
              />
            </label>
            <label className="text-sm">
              ความยาวแต่ละคิว (นาที)
              <input
                type="number"
                min={5}
                step={5}
                value={duration}
                onChange={(e) => setDuration(Number(e.target.value))}
                className="mt-1 block w-28 field"
              />
            </label>
          </div>

          {message && <p className="text-sm text-brand-blue-dark">{message}</p>}

          <div>
            <button
              type="submit"
              disabled={submitting || !counselorId}
              className="btn btn-primary"
            >
              {submitting ? "กำลังสร้าง..." : "สร้างคิวว่าง"}
            </button>
          </div>
        </form>
      </details>

      <section className="rounded-xl border border-black/10 p-4 dark:border-white/10">
        <h2 className="mb-3 font-medium">วันหยุด / ปิดทำการ</h2>
        <form onSubmit={handleAddClosedDate} className="mb-3 flex flex-wrap items-end gap-3">
          <label className="text-sm">
            วันที่
            <input
              type="date"
              value={closeDateInput}
              onChange={(e) => setCloseDateInput(e.target.value)}
              className="mt-1 block field"
            />
          </label>
          <label className="text-sm">
            เหตุผล (ถ้ามี)
            <input
              value={closeReason}
              onChange={(e) => setCloseReason(e.target.value)}
              className="mt-1 block field"
            />
          </label>
          <button
            type="submit"
            className="btn btn-neutral"
          >
            เพิ่มวันปิดทำการ
          </button>
        </form>
        <ul className="flex flex-wrap gap-2">
          {closedDates.map((cd) => (
            <li
              key={cd.id}
              className="flex items-center gap-2 rounded-full bg-gray-100 px-3 py-1 text-xs dark:bg-white/10"
            >
              {formatDate(cd.date)} {cd.reason ? `(${cd.reason})` : ""}
              <button
                onClick={() => handleRemoveClosedDate(cd.id)}
                className="btn-link text-red-600 dark:text-red-400"
              >
                ลบ
              </button>
            </li>
          ))}
        </ul>
      </section>

      <section>
        <h2 className="mb-3 font-medium">คิวที่สร้างไว้ (ล่าสุด 100 รายการ)</h2>
        <div className="mb-3 flex flex-col gap-3 rounded-xl border border-black/10 p-3 text-sm dark:border-white/10">
          <p className="text-xs text-black/60 dark:text-white/65">
            ลบหลายคิวพร้อมกัน คิวที่มีการจองอยู่ (ยังไม่ยกเลิก) จะถูกเก็บไว้ ไม่ถูกลบ
          </p>
          <div className="flex flex-wrap items-end gap-2">
            <button
              onClick={() =>
                bulkDelete(
                  { scope: "all" },
                  "ลบคิวที่ยังไม่ถึงทั้งหมดใช่หรือไม่? (คิวที่มีการจองจะไม่ถูกลบ)"
                )
              }
              className="btn btn-secondary text-red-600 dark:text-red-400"
            >
              ลบทั้งหมด
            </button>
          </div>
          <div className="flex flex-wrap items-end gap-2">
            <label>
              รายคน
              <select
                value={bulkCounselor}
                onChange={(e) => setBulkCounselor(e.target.value)}
                className="mt-1 block field"
              >
                <option value="">-- เลือกผู้ให้คำปรึกษา --</option>
                {counselors.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
            <button
              disabled={!bulkCounselor}
              onClick={() =>
                bulkDelete(
                  { scope: "counselor", counselorId: bulkCounselor },
                  "ลบคิวที่ยังไม่ถึงทั้งหมดของคนนี้ใช่หรือไม่? เวรที่มีเพื่อนร่วมเวรจะถูกลบทั้งเวร (คิวที่มีการจองจะไม่ถูกลบ)"
                )
              }
              className="btn btn-secondary text-red-600 dark:text-red-400"
            >
              ลบทั้งหมดของคนนี้
            </button>
          </div>
          <div className="flex flex-wrap items-end gap-2">
            <label>
              ทั้งวัน
              <input
                type="date"
                value={bulkDate}
                onChange={(e) => setBulkDate(e.target.value)}
                className="mt-1 block field"
              />
            </label>
            <button
              disabled={!bulkDate}
              onClick={() =>
                bulkDelete(
                  { scope: "date", date: bulkDate },
                  `ลบคิวทั้งหมดของวันที่ ${bulkDate} ใช่หรือไม่? (คิวที่มีการจองจะไม่ถูกลบ)`
                )
              }
              className="btn btn-secondary text-red-600 dark:text-red-400"
            >
              ลบทั้งหมดของวันนั้น
            </button>
          </div>
          {bulkMessage && <p className="text-sm text-brand-blue-dark">{bulkMessage}</p>}
        </div>
        {loading ? (
          <p className="text-sm text-black/50 dark:text-white/65">กำลังโหลด...</p>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-black/10 dark:border-white/10">
            <table className="w-full text-sm">
              <thead className="bg-black/5 text-left dark:bg-white/10">
                <tr>
                  <th className="p-2">วันที่</th>
                  <th className="p-2">เวลา</th>
                  <th className="p-2">ผู้ให้คำปรึกษา</th>
                  <th className="p-2">สถานะ</th>
                  <th className="p-2"></th>
                </tr>
              </thead>
              <tbody>
                {upcomingSlots.map((s) => (
                  <tr key={s.id} className="border-t border-black/5 dark:border-white/10">
                    <td className="p-2">{formatDate(s.date)}</td>
                    <td className="p-2">
                      {formatDateTime(s.startsAt)}-{formatDateTime(s.endsAt)}
                    </td>
                    <td className="p-2">
                      {editingId === s.id ? (
                        <div className="flex flex-col gap-2">
                          {[
                            { label: "ที่ 1", value: editMain, set: setEditMain, current: s.counselor },
                            { label: "ที่ 2", value: editPartner, set: setEditPartner, current: s.partner },
                          ].map((f) => (
                            <label key={f.label} className="flex items-center gap-2">
                              {f.label}
                              <select value={f.value} onChange={(e) => f.set(e.target.value)} className="field">
                                <option value="">-- ว่าง --</option>
                                {f.current && !counselors.some((c) => c.id === f.current!.id) && (
                                  <option value={f.current.id}>{f.current.name}</option>
                                )}
                                {counselors.map((c) => (
                                  <option key={c.id} value={c.id}>
                                    {c.name}
                                  </option>
                                ))}
                              </select>
                            </label>
                          ))}
                          {editError && <p className="text-xs text-red-600">{editError}</p>}
                          <div className="flex gap-3">
                            <button onClick={() => saveEdit(s.id)} className="btn-link text-brand-blue-dark">
                              บันทึก
                            </button>
                            <button onClick={() => setEditingId(null)} className="btn-link">
                              ยกเลิก
                            </button>
                          </div>
                        </div>
                      ) : (
                        <>
                          <span className="mr-3">
                            ที่ 1: {s.counselor ? s.counselor.name : <span className="opacity-60">ว่าง</span>}
                          </span>
                          <span>
                            ที่ 2: {s.partner ? s.partner.name : <span className="opacity-60">ว่าง</span>}
                          </span>
                        </>
                      )}
                    </td>
                    <td className="p-2">
                      {s.booking && s.booking.status !== "CANCELLED" ? (
                        <span className="rounded-full bg-red-100 px-2 py-0.5 text-xs text-red-700">
                          จองแล้ว: {s.booking.clientName}
                        </span>
                      ) : (
                        <span className="rounded-full bg-green-100 px-2 py-0.5 text-xs text-green-700">
                          ว่าง
                        </span>
                      )}
                    </td>
                    <td className="p-2 text-right">
                      <button onClick={() => startEdit(s)} className="btn-link mr-3">
                        แก้ไข
                      </button>
                      <button
                        onClick={() => handleDeleteSlot(s.id)}
                        className="btn-link text-red-600 dark:text-red-400"
                      >
                        ลบคิว
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
