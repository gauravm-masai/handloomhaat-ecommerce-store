import { NextResponse } from "next/server";
import { AccessDenied } from "@/modules/access/guard";
import { getStaff } from "@/modules/staff-auth/session";
import { readStaffAttachment } from "@/modules/support/staff";

/** A customer's private photo or PDF, sent only after the permission check. Never cached. */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const staff = await getStaff();
  if (!staff) return new NextResponse(null, { status: 401 });
  try {
    const file = await readStaffAttachment(staff.id, (await params).id);
    if (!file) return new NextResponse(null, { status: 404 });
    return new NextResponse(new Uint8Array(file.bytes), {
      headers: {
        "content-type": file.mimeType,
        "content-disposition": `inline; filename*=UTF-8''${encodeURIComponent(file.fileName)}`,
        "cache-control": "private, no-store",
        "x-content-type-options": "nosniff",
      },
    });
  } catch (error) {
    return new NextResponse(null, { status: error instanceof AccessDenied ? 403 : 502 });
  }
}
