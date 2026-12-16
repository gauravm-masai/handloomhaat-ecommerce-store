import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { AccessDenied } from "@/modules/access/guard";
import { addPortfolioPhoto } from "@/modules/artisans/profile";
import { MAX_UPLOAD_BYTES } from "@/modules/catalog/staff/editor-rules";
import { getStaff } from "@/modules/staff-auth/session";

const answer = (body: object, status: number) => NextResponse.json(body, { status });

// A photo is too large for a server action, so it has its own address. Who is
// uploading comes from the staff session, never from the form.
export async function POST(request: Request) {
  // Another site cannot post here with the staff cookie.
  const origin = request.headers.get("origin");
  if (origin && new URL(origin).host !== request.headers.get("host")) return answer({ ok: false, problem: "denied" }, 403);
  const staff = await getStaff();
  if (!staff) return answer({ ok: false, problem: "denied" }, 401);

  try {
    const form = await request.formData();
    const file = form.get("photo");
    if (!(file instanceof File) || file.size === 0 || file.size > MAX_UPLOAD_BYTES) {
      return answer({ ok: false, problem: "image", message: "Choose a photo of 4 MB or smaller." }, 400);
    }
    const result = await addPortfolioPhoto(staff.id, String(form.get("weaverId")), Number(form.get("version")), Buffer.from(await file.arrayBuffer()));
    if (result.ok) revalidatePath("/", "layout");
    return answer(result, result.ok ? 200 : 409);
  } catch (error) {
    if (error instanceof AccessDenied) return answer({ ok: false, problem: "denied" }, 403);
    console.error(`portfolio upload failed (${error instanceof Error ? error.name : "unknown"})`);
    return answer({ ok: false, problem: "server" }, 500);
  }
}
