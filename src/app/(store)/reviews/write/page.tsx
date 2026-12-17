import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ReviewForm } from "@/components/reviews/ReviewForm";
import { Breadcrumb } from "@/components/shop/Breadcrumb";
import { Container } from "@/components/ui/Container";
import { getShopperId } from "@/lib/session";
import { orderLabel } from "@/modules/checkout/service";
import { getStrings } from "@/modules/content/strings";
import { getWritable } from "@/modules/reviews/service";

// Private to the shopper and read on every request.
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Write a review" };

export default async function WriteReviewPage({ searchParams }: { searchParams: Promise<{ item?: string }> }) {
  const { item } = await searchParams;
  const customerId = await getShopperId();
  if (!customerId) redirect(`/login?next=${encodeURIComponent(`/reviews/write?item=${item ?? ""}`)}`);
  // Another shopper's order line, or an invented ID, looks exactly like a missing one.
  const [s, writable] = await Promise.all([getStrings(), getWritable(customerId, item ?? "")]);
  if (writable.state === "NOT_FOUND") notFound();

  return (
    <Container className="pb-16">
      <Breadcrumb
        label={s.text("reviews.crumb.label")}
        items={[{ label: s.text("listing.crumb.home"), href: s.link("listing.crumb.home").href }, { label: s.text("after.orders.crumb"), href: "/account/orders" }, { label: s.text("reviews.write.crumb") }]}
      />
      <h1 className="type-page-title text-peacock">{s.text("reviews.write.title")}</h1>
      {writable.state === "WRITE" ? (
        <>
          <p className="type-body mt-2">{s.text("reviews.write.for", { name: writable.product.name, number: orderLabel(writable.orderNumber) })}</p>
          <div className="mt-6">
            <ReviewForm orderItemId={writable.orderItemId} productName={writable.product.name} slug={writable.product.slug} copy={s.group("reviews.form")} />
          </div>
        </>
      ) : (
        <div className="mt-4 max-w-xl rounded-panel bg-sage p-5">
          <p className="type-body">{writable.state === "DONE" ? s.text("reviews.write.done") : s.text("reviews.write.notDelivered")}</p>
          <Link href={writable.state === "DONE" ? `/products/${writable.product.slug}/reviews` : "/account/orders"} className="type-body mt-3 inline-flex min-h-11 items-center text-peacock underline underline-offset-4">
            {writable.state === "DONE" ? s.text("reviews.order.view") : s.text("reviews.write.orders")}
          </Link>
        </div>
      )}
    </Container>
  );
}
