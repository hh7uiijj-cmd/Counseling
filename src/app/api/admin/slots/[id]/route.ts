import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";

const editSchema = z.object({
  counselorId: z.string().min(1).nullable(),
  partnerId: z.string().min(1).nullable(),
});

/** Change who sits a shift (works even when the shift already has a booking). */
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const parsed = editSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid_body", message: "ข้อมูลไม่ถูกต้อง" }, { status: 400 });
  }
  const { counselorId, partnerId } = parsed.data;
  if (counselorId && counselorId === partnerId) {
    return NextResponse.json(
      { error: "same_counselor", message: "เลือกผู้ให้คำปรึกษาซ้ำกันไม่ได้" },
      { status: 400 }
    );
  }

  const slot = await prisma.slot.findUnique({ where: { id } });
  if (!slot) return NextResponse.json({ error: "not_found" }, { status: 404 });

  const ids = [counselorId, partnerId].filter((v): v is string => Boolean(v));
  if (ids.length > 0) {
    const found = await prisma.counselor.count({ where: { id: { in: ids } } });
    if (found !== ids.length) {
      return NextResponse.json(
        { error: "counselor_not_found", message: "ไม่พบผู้ให้คำปรึกษาที่เลือก" },
        { status: 400 }
      );
    }
  }

  const updated = await prisma.slot.update({
    where: { id },
    data: { counselorId, partnerId },
    include: { counselor: true, partner: true, booking: true },
  });
  return NextResponse.json({ slot: updated });
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  const slot = await prisma.slot.findUnique({
    where: { id },
    include: { booking: true },
  });

  if (!slot) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }

  if (slot.booking && ["PENDING", "CONFIRMED"].includes(slot.booking.status)) {
    return NextResponse.json(
      {
        error: "has_active_booking",
        message: "คิวนี้มีการจองอยู่ กรุณายกเลิกการจองก่อนลบคิว",
      },
      { status: 409 }
    );
  }

  await prisma.slot.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
