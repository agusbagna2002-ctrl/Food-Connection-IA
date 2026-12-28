import { redirect } from "next/navigation";

export default async function Pedido({ params }: { params: Promise<{ id: string }> }) {
  redirect(`/?pedido=${encodeURIComponent((await params).id)}`);
}
